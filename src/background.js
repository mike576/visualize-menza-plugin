// Service worker: képkeresés a felhasználó gépén. Nincs saját szerver, nincs analitika.
// Kifelé csak az étel neve megy (pl. "paradicsomleves"), személyes adat soha.
import './parse.js';
import { DICTIONARY, KEYWORDS } from './dictionary.js';

const { normalize } = self.MenzaParse;
const CACHE_KEY = 'imgCache';
const BANNED_KEY = 'bannedUrls';
const NEGATIVE_TTL_MS = 7 * 24 * 3600 * 1000; // "nincs kép" eredmény 7 napig érvényes
const MAX_CACHE = 3000;
const SAFE_LICENSES = /^(cc0|pdm|by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)$/i;
const API_HEADERS = { 'Api-User-Agent': 'MenzaKepek-ChromeExtension/1.0' }; // általános, személyes adat nélkül

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'lookup') {
    lookup(msg.name, msg.en).then(sendResponse, (e) => sendResponse({ error: String(e) }));
    return true;
  }
  if (msg?.type === 'ban') {
    ban(msg.name, msg.url).then(() => lookup(msg.name, msg.en)).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg?.type === 'clearCache') {
    chrome.storage.local.remove([CACHE_KEY]).then(() => sendResponse(true));
    return true;
  }
  return false;
});

// ---------- tárolás ----------
let cacheMem = null;
async function getCache() {
  if (!cacheMem) cacheMem = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] || {};
  return cacheMem;
}
let saveTimer = null;
async function putCache(key, value) {
  const c = await getCache();
  c[key] = { ...value, ts: Date.now() };
  const keys = Object.keys(c);
  if (keys.length > MAX_CACHE) {
    keys.sort((a, b) => c[a].ts - c[b].ts).slice(0, keys.length - MAX_CACHE).forEach((k) => delete c[k]);
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.local.set({ [CACHE_KEY]: c }), 300);
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'local' && CACHE_KEY in ch && !ch[CACHE_KEY].newValue) cacheMem = {};
});
async function getBanned() {
  return new Set((await chrome.storage.local.get(BANNED_KEY))[BANNED_KEY] || []);
}
async function ban(name, url) {
  const b = await getBanned();
  if (url) b.add(url);
  await chrome.storage.local.set({ [BANNED_KEY]: [...b] });
  const c = await getCache();
  delete c[normalize(name)];
  await chrome.storage.local.set({ [CACHE_KEY]: c });
}
async function getSettings() {
  const s = await chrome.storage.local.get(['pexelsKey', 'useOnline']);
  return { pexelsKey: s.pexelsKey || '', useOnline: s.useOnline !== false };
}

// ---------- fő keresés ----------
const inflight = new Map();
function lookup(name, en) {
  const key = normalize(name || '');
  if (!key) return Promise.resolve(null);
  if (!inflight.has(key)) {
    const p = doLookup(key, name, en).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return inflight.get(key);
}

async function doLookup(key, name, en) {
  const banned = await getBanned();
  const ok = (r) => r && r.thumb && !banned.has(r.thumb);

  // 1. helyi gyorsítótár
  const cache = await getCache();
  const hit = cache[key];
  if (hit && (hit.none ? Date.now() - hit.ts < NEGATIVE_TTL_MS : ok(hit))) return hit.none ? null : hit;

  // 2. beépített szótár – konkrét ételnév (leghosszabb egyező kulcs nyer)
  const dict = dictMatch(key, false);
  if (ok(dict)) return dict; // statikus adat, nem kell cache-elni

  const settings = await getSettings();
  const query = (en || '').trim();
  let r = null;
  const errors = { n: 0 };
  if (settings.useOnline) {
    // 3. Openverse (kulcs nélkül, max 1 kérés/mp; névtelen napi kvóta esetén kihagyjuk)
    r = await safe(() => openverse(query || name, banned, !!query), errors);
    // 4. magyar Wikipédia fő kép (Commons-licencadatokkal)
    if (!ok(r)) r = await safe(() => wikipedia(name, banned), errors);
    // 5. Pexels (opcionális, saját kulccsal)
    if (!ok(r) && settings.pexelsKey) r = await safe(() => pexels(query || name, settings.pexelsKey, banned), errors);
  }
  // +1. kulcsszavas tartalék a szótárból (pl. "…leves" → leves-kép)
  if (!ok(r)) {
    const kw = dictMatch(key, true);
    if (ok(kw)) return kw;
  }
  if (ok(r)) {
    await putCache(key, r);
    return r;
  }
  // "nincs kép"-et csak akkor jegyzünk meg, ha minden forrás rendben válaszolt (nem hálózati hiba / kvóta)
  if (settings.useOnline && !errors.n) await putCache(key, { none: true });
  return null;
}

async function safe(fn, errors) {
  try { return await fn(); } catch (e) { if (errors) errors.n++; console.warn('[MenzaKepek]', String(e)); return null; }
}

function dictMatch(key, generic) {
  const table = generic ? KEYWORDS : DICTIONARY;
  let best = null;
  for (const k of Object.keys(table)) {
    if (key.includes(k) && (!best || k.length > best.length)) best = k;
  }
  return best ? { ...table[best], via: generic ? 'kulcsszó' : 'szótár', matched: best } : null;
}

// ---------- Openverse ----------
let lastOpenverse = 0;
let ovChain = Promise.resolve();
function openverseSlot() {
  // sorba állítja a kéréseket, hogy legfeljebb 1 kérés/mp menjen ki
  const p = ovChain.then(async () => {
    const wait = lastOpenverse + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastOpenverse = Date.now();
  });
  ovChain = p.catch(() => {});
  return p;
}
const OV_BLOCK_KEY = 'openverseBlockedUntil';
async function openverse(q, banned, english) {
  const until = (await chrome.storage.local.get(OV_BLOCK_KEY))[OV_BLOCK_KEY] || 0;
  if (Date.now() < until) return null; // kvóta kimerült – a Wikipédia veszi át
  const queries = [q];
  const words = q.split(/\s+/);
  if (words.length > 2) queries.push(words.slice(0, english ? 2 : 1).join(' '));
  for (const qq of queries) {
    await openverseSlot();
    const u = new URL('https://api.openverse.org/v1/images/');
    u.search = new URLSearchParams({ q: qq + (english ? ' food' : ''), page_size: '10', mature: 'false' });
    const res = await fetch(u, { credentials: 'omit' });
    if (res.status === 429) {
      const ra = Math.min(Number(res.headers.get('retry-after')) || 3600, 24 * 3600);
      await chrome.storage.local.set({ [OV_BLOCK_KEY]: Date.now() + ra * 1000 });
      throw new Error('Openverse kvóta (429), szünet ' + ra + ' mp');
    }
    if (!res.ok) throw new Error('Openverse ' + res.status);
    const data = await res.json();
    for (const it of data.results || []) {
      if (it.mature || !SAFE_LICENSES.test(it.license || '')) continue;
      const thumb = it.thumbnail || it.url;
      if (!thumb || banned.has(thumb)) continue;
      return {
        thumb,
        page: it.foreign_landing_url || it.url,
        author: it.creator || 'ismeretlen',
        license: licenseLabel(it.license, it.license_version),
        licenseUrl: it.license_url || '',
        source: 'Openverse' + (it.source ? ' / ' + it.source : ''),
        via: 'Openverse',
      };
    }
  }
  return null;
}
function licenseLabel(l, v) {
  if (!l) return '';
  if (/^cc0$/i.test(l)) return 'CC0';
  if (/^pdm$/i.test(l)) return 'Public domain';
  return 'CC ' + l.toUpperCase() + (v ? ' ' + v : '');
}

// ---------- Wikipédia / Commons ----------
async function wikiApi(params) {
  const u = new URL('https://hu.wikipedia.org/w/api.php');
  u.search = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const res = await fetch(u, { credentials: 'omit', headers: API_HEADERS });
  if (!res.ok) throw new Error('Wikipedia ' + res.status);
  return res.json();
}
const strip = (h) => (h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
async function wikipedia(name, banned) {
  const s = await wikiApi({
    action: 'query', generator: 'search', gsrsearch: name, gsrlimit: '3', gsrnamespace: '0',
    prop: 'pageimages', piprop: 'name', redirects: '1',
  });
  const pages = (s.query?.pages || []).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const p of pages) {
    if (!p.pageimage) continue;
    const info = await wikiApi({
      action: 'query', titles: 'File:' + p.pageimage, prop: 'imageinfo',
      iiprop: 'url|extmetadata', iiurlwidth: '400',
    });
    const ii = info.query?.pages?.[0]?.imageinfo?.[0];
    if (!ii || banned.has(ii.thumburl)) continue;
    const m = ii.extmetadata || {};
    return {
      thumb: ii.thumburl || ii.url,
      page: ii.descriptionurl,
      author: strip(m.Artist?.value).slice(0, 80) || 'ismeretlen',
      license: strip(m.LicenseShortName?.value) || 'lásd forrás',
      licenseUrl: m.LicenseUrl?.value || '',
      source: 'Wikipédia: ' + p.title,
      via: 'Wikipédia',
    };
  }
  return null;
}

// ---------- Pexels (opcionális) ----------
async function pexels(q, key, banned) {
  const granted = await chrome.permissions.contains({ origins: ['https://api.pexels.com/*'] });
  if (!granted) return null;
  const u = new URL('https://api.pexels.com/v1/search');
  u.search = new URLSearchParams({ query: q, per_page: '5' });
  const res = await fetch(u, { credentials: 'omit', headers: { Authorization: key } });
  if (!res.ok) throw new Error('Pexels ' + res.status);
  const data = await res.json();
  for (const ph of data.photos || []) {
    const thumb = ph.src?.medium;
    if (!thumb || banned.has(thumb)) continue;
    return {
      thumb, page: ph.url, author: ph.photographer || 'ismeretlen',
      license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
      source: 'Pexels', via: 'Pexels',
    };
  }
  return null;
}
