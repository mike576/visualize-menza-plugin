// Service worker: képkeresés a felhasználó gépén. Nincs saját szerver, nincs analitika.
// Kifelé csak az étel neve / angol keresőkifejezése megy (pl. "broccoli cream soup"), személyes adat soha.
import './parse.js';
import './query.js';
import './i18n.js';
import './cloud-config.js';
import './cloud.js';
import { DICTIONARY, KEYWORDS } from './dictionary.js';

const { normalize } = self.MenzaParse;
const { analyze, score, fold } = self.MenzaQuery;
const I18N = self.MenzaI18n;
const Cloud = self.MenzaCloud;
const T = I18N.t;
const setActionTitle = () => chrome.action.setTitle({ title: T('opt.actionTitle') }).catch(() => {});
const i18nReady = I18N.init(setActionTitle);
i18nReady.then(setActionTitle);
const CACHE_KEY = 'imgCache';
const BANNED_KEY = 'bannedUrls';
const NEGATIVE_TTL_MS = 7 * 24 * 3600 * 1000; // "nincs kép" eredmény 7 napig érvényes
const APPROX_TTL_MS = 3 * 24 * 3600 * 1000; // "hasonló kép" 3 nap múlva újrapróbáljuk
const MAX_CACHE = 3000;
const SAFE_LICENSES = /^(cc0|pdm|by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)$/i;
const COMMONS_LICENSE = /^(cc0|cc[ -]?by|public domain|pd\b|pdm)/i;
const API_HEADERS = { 'Api-User-Agent': 'MenzaKepek-ChromeExtension/2.1' }; // általános, személyes adat nélkül

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

const MSG_TYPES = new Set(['lookup', 'ban', 'candidates', 'pick', 'clearCache', 'exportPicks', 'importPicks', 'braveTest', 'status',
  'cloudStatus', 'cloudSignIn', 'cloudSignOut', 'cloudUpload', 'cloudUndo', 'cloudLock', 'cloudRemove', 'cloudSetCode', 'cloudShareCode', 'cloudSync',
  'cloudCounting', 'cloudDevices']);
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!MSG_TYPES.has(msg?.type)) return false;
  // előbb a nyelvi beállítás töltődjön be, hogy az állapotüzenetek a választott nyelven készüljenek
  i18nReady.then(() => handle(msg)).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true;
});
function handle(msg) {
  const reply = (p) => p;
  switch (msg.type) {
    case 'lookup': return reply(lookup(msg.name, msg.en));
    case 'ban': return reply(ban(msg.name, msg.url).then(() => lookup(msg.name, msg.en)));
    case 'candidates': return reply(candidates(msg.name, msg.en, msg.q));
    case 'pick': return reply(pick(msg.name, msg.item));
    case 'clearCache': return reply(chrome.storage.local.remove([CACHE_KEY]).then(() => { cacheMem = {}; return true; }));
    case 'exportPicks': return reply(exportPicks());
    case 'importPicks': return reply(importPicks(msg.data));
    case 'braveTest': return reply(braveTest(msg.key).catch((e) => ({ ok: false, error: String(e.message || e), kind: e.kind || 'error' })));
    case 'status': return reply(searchStatus());
    case 'cloudStatus': return reply(Cloud.status());
    case 'cloudSignIn': return reply(Cloud.signIn(msg.password, !!msg.admin).catch(cloudErr));
    case 'cloudSignOut': return reply(Cloud.signOut().then(() => true));
    case 'cloudUpload': return reply(cloudUpload().catch(cloudErr));
    case 'cloudUndo': return reply(Cloud.undo(normalize(msg.name)).then(cloudView).catch(cloudErr));
    case 'cloudLock': return reply(Cloud.setLock(normalize(msg.name), !!msg.locked).then(cloudView).catch(cloudErr));
    case 'cloudRemove': return reply(Cloud.remove(normalize(msg.name)).then(() => lookup(msg.name, msg.en)).catch(cloudErr));
    case 'cloudSetCode': return reply(Cloud.setCode(msg.code));
    case 'cloudShareCode': return reply(Cloud.shareCode());
    case 'cloudSync': return reply(Cloud.sync(true).catch(cloudErr));
    case 'cloudCounting': return reply(Cloud.setCounting(!!msg.on));
    case 'cloudDevices': return reply(Cloud.deviceStats().catch(cloudErr));
    default: return Promise.resolve(null);
  }
}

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
  const keys = Object.keys(c).filter((k) => !c[k].pinned); // a kézzel választott képeket sosem dobjuk ki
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
// https-kép, vagy a felhasználó által beillesztett, helyben kicsinyített kép (data:image/…, max ~400 KB)
function okImgUrl(u) {
  return typeof u === 'string' && (/^https:\/\//.test(u) || (/^data:image\/(jpeg|png|webp);base64,/.test(u) && u.length < 400000));
}
async function pick(name, item) {
  if (!item?.thumb || !okImgUrl(item.thumb)) return null;
  if (item.big && !okImgUrl(item.big)) item.big = item.thumb;
  const b = await getBanned();
  if (b.delete(item.thumb)) await chrome.storage.local.set({ [BANNED_KEY]: [...b] });
  const clean = pickFields(item);
  // a gépen is megjegyezzük (biztonsági másolat, és ha nincs közös képtár)
  await putCache(normalize(name), { ...clean, name: String(name).slice(0, 200), pinned: true, via: 'saját választás' });
  const local = { ...clean, pinned: true, via: 'saját választás' };
  if (!(await Cloud.session()).signedIn) return local;
  // közös képtár: a választás mindenkinél megjelenik (beillesztett kép csak linkként, ha van eredeti címe)
  try {
    return cloudView(await Cloud.put(normalize(name), name, clean));
  } catch (e) {
    return { ...local, cloudError: { kind: e.kind || 'error', msg: cloudMsg(e) } };
  }
}
// a felhőből jött közös választás a panel számára
function cloudView(d) {
  if (!d || d.deleted || !d.thumb) return null;
  return { ...pickFields(d), via: d.via, cloud: true, pinned: true, locked: !!d.locked, hasPrev: !!d.prev?.thumb };
}
function cloudMsg(e) {
  const k = e?.kind || 'error';
  return T('cloud.err.' + (['password', 'tooMany', 'signedOut', 'config', 'network', 'denied', 'quota', 'locked', 'noLink', 'noPrev'].includes(k) ? k : 'error'));
}
function cloudErr(e) { return { error: cloudMsg(e), kind: e?.kind || 'error' }; }
async function cloudUpload() {
  const c = await getCache();
  const picks = {};
  for (const [k, v] of Object.entries(c)) if (v.pinned) picks[k] = { ...pickFields(v), name: v.name || k.charAt(0).toUpperCase() + k.slice(1) };
  return Cloud.uploadAll(picks, (k, v) => v.name);
}
function pickFields(r) {
  const { thumb, big, page, author, license, licenseUrl, source, orig } = r;
  const out = { thumb, big: big || thumb, page, author, license, licenseUrl, source };
  // beillesztett képnél az eredeti kép https-címe (ha a vágólap tartalmazta) – a közös képtárba csak ez kerül
  if (typeof orig === 'string' && /^https:\/\//.test(orig) && orig.length <= 2000) out.orig = orig;
  return out;
}
// A kézzel kiválasztott képek exportja/importja (pl. hogy egy osztály megossza egymással) – csak ételnév + kép-URL.
async function exportPicks() {
  const c = await getCache();
  const out = {};
  for (const [k, v] of Object.entries(c)) if (v.pinned) out[k] = pickFields(v);
  return out;
}
async function importPicks(data) {
  if (!data || typeof data !== 'object') return 0;
  let n = 0;
  for (const [k, v] of Object.entries(data)) {
    if (typeof k !== 'string' || !v || typeof v.thumb !== 'string' || !okImgUrl(v.thumb)) continue;
    const item = pickFields(v);
    for (const f of Object.keys(item)) if (item[f] != null && typeof item[f] !== 'string') delete item[f];
    if (item.big && !okImgUrl(item.big)) item.big = item.thumb;
    if (item.page && !/^https:\/\//.test(item.page)) item.page = '';
    await putCache(normalize(k), { ...item, pinned: true, via: 'saját választás' });
    n++;
  }
  return n;
}
async function getSettings() {
  const s = await chrome.storage.local.get(['pexelsKey', 'braveKey', 'useOnline']);
  return { pexelsKey: s.pexelsKey || '', braveKey: s.braveKey || '', useOnline: s.useOnline !== false };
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

  // 0. közös képtár (felhő): amit egy szülő kiválasztott, az mindenkinél megjelenik
  if ((await Cloud.session()).signedIn) {
    await Cloud.sync().catch((e) => console.warn('[MenzaKepek] cloud', String(e)));
    const cv = cloudView(await Cloud.get(key));
    if (cv) return cv;
  }

  // 1. helyi gyorsítótár (a kézzel választott kép mindig nyer)
  const cache = await getCache();
  const hit = cache[key];
  if (hit) {
    const age = Date.now() - hit.ts;
    if (hit.none && age < NEGATIVE_TTL_MS) return null;
    if (!hit.none && ok(hit) && (hit.pinned || !hit.approx || age < APPROX_TTL_MS)) return hit;
  }

  const a = analyze(name, (en || '').trim() || null);

  // 2. beépített szótár – konkrét ételnév, de csak ha az étel típusa is egyezik
  //    (a „spenót” bejegyzés ne adjon spenótképet a „spenótos tésztához”)
  const dict = dictMatch(key, a);
  if (ok(dict)) return dict; // statikus adat, nem kell cache-elni

  const settings = await getSettings();
  const errors = { n: 0 };
  let braveFail = null; // ha a Brave nem működött (keret elfogyott, kulcshiba…), a tartalék képet jelöljük
  let best = null; // a legjobb (nem feltétlenül „jó”) jelölt
  const consider = (list) => {
    for (const c of list || []) {
      if (!ok(c)) continue;
      const sc = score(c.text, a);
      if (!best || sc.score > best.sc.score) best = { c, sc };
    }
    return best && best.sc.good;
  };

  if (settings.useOnline && settings.braveKey) {
    // 2b. Brave Search képkereső (saját kulccsal) – a Google-höz hasonló, valódi ételfotók.
    //     A magyar ételnevet keressük (kísérő nélkül), a Brave saját sorrendjében.
    let r = null;
    try { r = await brave(braveQuery(name, a), settings.braveKey, 10); } catch (e) { braveFail = failInfo(e); errors.n++; console.warn('[MenzaKepek]', String(e)); }
    const top = braveBest(r, a);
    if (top) {
      const out = { ...pickFields(top), via: 'Brave' };
      await putCache(key, out);
      return out;
    }
  }

  if (settings.useOnline) {
    const qs = a.queries.slice(0, 4);
    // 3. Openverse – csak az első kifejezésre (névtelen napi kvóta ~10 keresés)
    if (qs[0]) consider(await safe(() => openverse(qs[0]), errors));
    // 4. Wikimedia Commons fájlkeresés, egyre általánosabb kifejezésekkel, + magyar Wikipédia
    for (const q of qs) {
      if (best?.sc.good) break;
      consider(await safe(() => commons(q, 12), errors));
    }
    if (!best?.sc.good) consider(await safe(() => wikipedia(name), errors));
    // 5. Pexels (opcionális, saját kulccsal)
    if (!best?.sc.good && settings.pexelsKey) consider(await safe(() => pexels(qs[0] || name, settings.pexelsKey), errors));
  }

  if (best?.sc.good) {
    const r = { ...pickFields(best.c), via: best.c.via, score: best.sc.score };
    // ha a Brave nem működött, a tartalék képet NEM jegyezzük meg, hogy a keret újraindulása után Brave-kép jöjjön
    if (braveFail) return { ...r, fallback: braveFail };
    await putCache(key, r);
    return r;
  }
  // +1. nincs biztos találat → általános kép az étel típusa szerint, „hasonló kép” jelöléssel
  const kw = keywordMatch(key, a);
  const approx = ok(kw) ? kw : best && best.sc.score >= 3 ? { ...pickFields(best.c), via: best.c.via } : null;
  if (approx) {
    const r = { ...approx, approx: true };
    if (settings.useOnline && !errors.n) await putCache(key, r);
    return braveFail ? { ...r, fallback: braveFail } : r;
  }
  // "nincs kép"-et csak akkor jegyzünk meg, ha minden forrás rendben válaszolt (nem hálózati hiba / kvóta)
  if (settings.useOnline && !errors.n) await putCache(key, { none: true });
  return braveFail ? { none: true, fallback: braveFail } : null;
}

/** Több jelölt a kép-választóhoz (kattintásra nyíló nagy nézet). q = a felhasználó saját keresőszava. */
async function candidates(name, en, q) {
  const a = analyze(name, (en || '').trim() || null);
  const banned = await getBanned();
  const seen = new Set();
  const out = [];
  const add = (list, custom) => {
    for (const c of list || []) {
      if (!c.thumb || seen.has(c.thumb) || banned.has(c.thumb)) continue;
      const sc = score(c.text, custom ? analyze(q) : a);
      // nyilvánvalóan nem étel / nem gyereknek való; a választóban csak a valószínű ételképek jelenjenek meg
      if (sc.bad || sc.score < (custom ? -4 : 0)) continue;
      seen.add(c.thumb);
      out.push({ ...pickFields(c), via: c.via, score: custom ? sc.score + 100 - out.length : sc.score });
    }
  };
  // Brave: a saját sorrendjét tartjuk meg (az a jó), csak a nyilvánvalóan rossz képeket dobjuk ki
  const addBrave = (list, an, base) => {
    (list || []).forEach((c, i) => {
      if (!c.thumb || seen.has(c.thumb) || banned.has(c.thumb) || braveBad(c, an)) return;
      seen.add(c.thumb);
      out.push({ ...pickFields(c), via: c.via, score: base - i });
    });
  };
  const { braveKey, useOnline } = await getSettings();
  const useBrave = useOnline && braveKey;
  let braveFail = null;
  const braveTry = async (fn) => { try { return await fn(); } catch (e) { braveFail = braveFail || failInfo(e); return null; } };
  if (q && q.trim()) {
    const qq = q.trim().slice(0, 80);
    const qa = analyze(qq);
    if (useBrave) addBrave(await braveTry(() => brave(qq, braveKey, 20)), qa, 200);
    add(await safe(() => commons(qq, 16)), true);
    if (qa.queries[0] && qa.queries[0] !== qq) add(await safe(() => commons(qa.queries[0], 12)), true);
  } else {
    const k = normalize(name);
    if (useBrave) addBrave(await braveTry(() => brave(braveQuery(name, a), braveKey, 20)), a, 50);
    const d = dictMatch(k, a);
    if (d) add([{ ...d, text: d.matched + ' ' + a.type }]);
    for (const qq of a.queries.slice(0, 3)) add(await safe(() => commons(qq, 12)));
    add(await safe(() => wikipedia(name)));
    const kw = keywordMatch(k, a);
    if (kw) add([{ ...kw, text: kw.matched }]);
  }
  out.sort((x, y) => y.score - x.score);
  return { items: out.slice(0, 15), queries: a.queries.slice(0, 3), fallback: braveFail };
}

async function safe(fn, errors) {
  try { return await fn(); } catch (e) { if (errors) errors.n++; console.warn('[MenzaKepek]', String(e)); return null; }
}

// a szótár kulcsai ékezet nélkül is egyeznek
const DICT_F = Object.keys(DICTIONARY).map((k) => [fold(k), k]).sort((x, y) => y[0].length - x[0].length);
const KW_F = Object.keys(KEYWORDS).map((k) => [fold(k), k]).sort((x, y) => y[0].length - x[0].length);
function dictMatch(key, a) {
  const f = fold(key);
  for (const [fk, k] of DICT_F) {
    if (!f.includes(fk)) continue;
    // Elfogadjuk, ha a kulcs az ételnév nagy részét lefedi, vagy tartalmazza az étel típusát
    // („paradicsomleves” ⊃ „leves”), de nem csak a puszta típus, ha van összetevő is
    // (a „főzelék” kép ne legyen a „spenótfőzeléké”, a „kakaó” ne a „kakaós csigáé”).
    const fkc = fk.replace(/ /g, '');
    const covers = fkc.length >= (a.mainFolded || f.replace(/ /g, '')).length * 0.6;
    const typed = a.typeHu && fkc.includes(a.typeHu) && !(fkc === a.typeHu && a.ingHu.length);
    if (!covers && !typed) continue;
    return { ...DICTIONARY[k], via: 'szótár', matched: k };
  }
  return null;
}
// Általános kép: először az étel TÍPUSA (leves, tészta, mártás), csak utána egy összetevő.
function keywordMatch(key, a) {
  const f = fold(key);
  if (a.typeHu) {
    const t = KW_F.find(([fk]) => a.typeHu.includes(fk) || fk.includes(a.typeHu));
    if (t) return { ...KEYWORDS[t[1]], via: 'általános kép', matched: t[1] };
  }
  for (const [fk, k] of KW_F) if (f.includes(fk)) return { ...KEYWORDS[k], via: 'általános kép', matched: k };
  return null;
}

// ---------- sebességkorlát forrásonként ----------
function limiter(minGapMs) {
  let last = 0, chain = Promise.resolve();
  return () => {
    const p = chain.then(async () => {
      const wait = last + minGapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
    });
    chain = p.catch(() => {});
    return p;
  };
}
const openverseSlot = limiter(1100); // max 1 kérés/mp
const wikiSlot = limiter(700);
async function blocked(k) { return Date.now() < ((await chrome.storage.local.get(k))[k] || 0); }
async function block(k, res, dflt, maxSec) {
  const ra = Math.min(Number(res.headers.get('retry-after')) || dflt, maxSec || 24 * 3600);
  await chrome.storage.local.set({ [k]: Date.now() + ra * 1000 });
  return ra;
}

// ---------- Openverse ----------
const OV_BLOCK_KEY = 'openverseBlockedUntil';
async function openverse(q) {
  if (await blocked(OV_BLOCK_KEY)) return null; // kvóta kimerült – a Commons veszi át
  await openverseSlot();
  const u = new URL('https://api.openverse.org/v1/images/');
  u.search = new URLSearchParams({ q, page_size: '20', mature: 'false' });
  const res = await fetch(u, { credentials: 'omit' });
  if (res.status === 429) throw new Error('Openverse kvóta (429), szünet ' + (await block(OV_BLOCK_KEY, res, 3600)) + ' mp');
  if (!res.ok) throw new Error('Openverse ' + res.status);
  const data = await res.json();
  return (data.results || [])
    .filter((it) => !it.mature && SAFE_LICENSES.test(it.license || '') && (it.thumbnail || it.url))
    .map((it) => ({
      thumb: it.thumbnail || it.url,
      big: it.url || it.thumbnail,
      page: it.foreign_landing_url || it.url,
      author: it.creator || 'ismeretlen',
      license: licenseLabel(it.license, it.license_version),
      licenseUrl: it.license_url || '',
      source: 'Openverse' + (it.source ? ' / ' + it.source : ''),
      via: 'Openverse',
      text: [it.title, ...(it.tags || []).map((t) => t.name)].join(' '),
    }));
}
function licenseLabel(l, v) {
  if (!l) return '';
  if (/^cc0$/i.test(l)) return 'CC0';
  if (/^pdm$/i.test(l)) return 'Public domain';
  return 'CC ' + l.toUpperCase() + (v ? ' ' + v : '');
}

// ---------- Wikimedia Commons / Wikipédia ----------
const WIKI_BLOCK_KEY = 'wikiBlockedUntil';
async function wikiApi(host, params) {
  if (await blocked(WIKI_BLOCK_KEY)) throw new Error('Wikimedia szünet (429)');
  await wikiSlot();
  const u = new URL(`https://${host}/w/api.php`);
  u.search = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const res = await fetch(u, { credentials: 'omit', headers: API_HEADERS });
  if (res.status === 429) throw new Error('Wikimedia 429, szünet ' + (await block(WIKI_BLOCK_KEY, res, 600)) + ' mp');
  if (!res.ok) throw new Error(host + ' ' + res.status);
  return res.json();
}
const strip = (h) => (h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const bigOf = (thumb) => (thumb || '').replace(/\/500px-/, '/960px-');
function commonsItem(p, extraText) {
  const ii = p.imageinfo?.[0];
  if (!ii) return null;
  const m = ii.extmetadata || {};
  const lic = strip(m.LicenseShortName?.value);
  if (!COMMONS_LICENSE.test(lic)) return null;
  const thumb = ii.thumburl || ii.url;
  return {
    thumb,
    big: ii.thumburl ? bigOf(ii.thumburl) : ii.url,
    page: ii.descriptionurl,
    author: strip(m.Artist?.value).slice(0, 80) || 'ismeretlen',
    license: lic || 'lásd forrás',
    licenseUrl: m.LicenseUrl?.value || '',
    source: 'Wikimedia Commons',
    via: 'Commons',
    text: [p.title.replace(/^File:/, '').replace(/\.\w+$/, ''), strip(m.Categories?.value).replace(/\|/g, ' '),
      strip(m.ObjectName?.value), extraText || ''].join(' '),
  };
}
const II = { prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '500',
  iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Categories|ObjectName' };
async function commons(q, limit) {
  const s = await wikiApi('commons.wikimedia.org', {
    action: 'query', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6',
    gsrlimit: String(limit || 12), ...II,
  });
  return (s.query?.pages || [])
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .map((p) => commonsItem(p))
    .filter(Boolean);
}
async function wikipedia(name) {
  const s = await wikiApi('hu.wikipedia.org', {
    action: 'query', generator: 'search', gsrsearch: name, gsrlimit: '3', gsrnamespace: '0',
    prop: 'pageimages', piprop: 'name', redirects: '1',
  });
  const pages = (s.query?.pages || []).filter((p) => p.pageimage).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  if (!pages.length) return [];
  const info = await wikiApi('hu.wikipedia.org', {
    action: 'query', titles: pages.map((p) => 'File:' + p.pageimage).join('|'), ...II,
  });
  const byFile = new Map((info.query?.pages || []).map((p) => [fold(p.title.replace(/^(File|Fájl):/, '')), p]));
  return pages.map((p) => {
    const fp = byFile.get(fold(p.pageimage.replace(/_/g, ' ')));
    const it = fp && commonsItem(fp, p.title);
    return it && { ...it, source: 'Wikipédia: ' + p.title, via: 'Wikipédia' };
  }).filter(Boolean);
}

// ---------- Brave Search képkereső (opcionális, saját kulccsal) ----------
// https://api-dashboard.search.brave.com/app/documentation/image-search/get-started
// Kifelé csak a keresőszó (ételnév) megy; a kulcs csak ezen a gépen, a chrome.storage-ban van.
const BRAVE_ORIGIN = { origins: ['https://api.search.brave.com/*'] };
const BRAVE_BLOCK_KEY = 'braveBlockedUntil';
const braveSlot = limiter(1100); // az ingyenes/alap csomag 1 kérés/mp
const braveMem = new Map(); // ugyanarra a szóra egy munkameneten belül nem kérdezünk újra
function braveQuery(name, a) {
  // „Temesvári csirketokány bulgurral” → „temesvári csirketokány” (a kísérő elvinné a találatot)
  const words = String(name).trim().split(/\s+/);
  // -val/-vel és hasonult alakjai: bulgurral, csirkehússal, rizzsel
  const main = words.filter((w) => !(/(v[ae]l|([bcdfghjklmnprstvz])\2[ae]l|zzsel|ccsel|ssz[ae]l)$/i.test(w) && w.length > 5));
  // ha a kísérő nélkül csak egy rövid jelző maradna („Párolt rizzsel”), a teljes nevet keressük
  const okMain = main.length >= 2 || (main.length === 1 && main[0].length >= 8);
  return (okMain ? main : words).join(' ').toLowerCase().slice(0, 100);
}
// havi keret vs. másodperces korlát: a Brave 429-es válaszában a meta.quota_current / quota_limit,
// vagy a havi X-RateLimit-Remaining = 0 jelzi, hogy a keret fogyott el
function isQuota(res, body) {
  const m = body?.error?.meta || {};
  if (m.quota_limit != null && m.quota_current != null && Number(m.quota_current) >= Number(m.quota_limit)) return true;
  if (/QUOTA/i.test(String(body?.error?.code || ''))) return true;
  const rem = rlPair(res, 'x-ratelimit-remaining');
  return rem.length > 1 && rem[rem.length - 1] <= 0;
}
function braveBad(c, a) {
  const sc = score(c.text, a);
  return sc.bad || c.confidence === 'low';
}
function braveBest(list, a) {
  return (list || []).find((c) => !braveBad(c, a)) || null;
}
let braveLocale = true; // country=HU + search_lang=hu; ha a Brave elutasítja, ALL-ra váltunk
async function braveFetch(q, key, count, locale) {
  await braveSlot();
  const u = new URL('https://api.search.brave.com/res/v1/images/search');
  const p = { q, safesearch: 'strict', count: String(count || 10), spellcheck: 'false' };
  Object.assign(p, locale ? { country: 'HU', search_lang: 'hu' } : { country: 'ALL' });
  u.search = new URLSearchParams(p);
  return fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json', 'X-Subscription-Token': key } });
}
async function braveErr(res) {
  // a Brave hibaválasza: {"error":{"code":"SUBSCRIPTION_TOKEN_INVALID","detail":"…","meta":{"component":"authentication"}}}
  const j = await res.json().catch(() => ({}));
  const e = j.error || {};
  const code = String(e.code || '');
  return { code: code || String(res.status), detail: String(e.detail || code || res.status).slice(0, 160), meta: e.meta || {},
    auth: /TOKEN|SUBSCRIPTION|AUTH/i.test(code) || e.meta?.component === 'authentication' };
}

// ---- a Brave állapota: a panel és a beállítások oldal ebből írja ki, ha a keresés nem működik ----
// kind: 'quota' (elfogyott a havi keret) | 'rate' (túl sok kérés) | 'key' (kulcshiba) | 'perm' (nincs engedély) | 'error'
const BRAVE_STATUS_KEY = 'braveStatus';
const KEY_ERR_PAUSE_S = 10 * 60; // rossz kulccsal 10 percig nem próbálkozunk minden ételnél újra
function braveError(kind, msg, until) {
  const e = new Error(msg);
  e.kind = kind;
  e.until = until || 0;
  return e;
}
function failInfo(e) {
  return { src: 'Brave', kind: e?.kind || 'error', msg: String(e?.message || e).slice(0, 200), until: e?.until || 0 };
}
async function setBraveStatus(st) {
  const cur = (await chrome.storage.local.get(BRAVE_STATUS_KEY))[BRAVE_STATUS_KEY];
  if (!st && !cur) return;
  if (st) await chrome.storage.local.set({ [BRAVE_STATUS_KEY]: { ...st, ts: Date.now() } });
  else await chrome.storage.local.remove(BRAVE_STATUS_KEY);
}
async function braveFailWith(kind, msg, untilMs) {
  const e = braveError(kind, msg, untilMs);
  if (untilMs) await chrome.storage.local.set({ [BRAVE_BLOCK_KEY]: untilMs });
  await setBraveStatus(failInfo(e));
  throw e;
}
// X-RateLimit-* fejlécek: "másodperces, havi" párok, pl. Remaining: "0, 14999", Reset: "1, 1419704"
function rlPair(res, h) {
  return String(res.headers.get(h) || '').split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
}
function monthlyReset(res) {
  const r = rlPair(res, 'x-ratelimit-reset');
  return r.length > 1 ? r[r.length - 1] : 0;
}
const huDate = (ms) => I18N.date(ms); // „december 31.” / „31 December”
async function searchStatus() {
  const { braveKey, useOnline } = await getSettings();
  if (!useOnline || !braveKey) return { brave: null };
  const s = await chrome.storage.local.get([BRAVE_STATUS_KEY, BRAVE_BLOCK_KEY]);
  const st = s[BRAVE_STATUS_KEY];
  if (!st) return { brave: { ok: true } };
  // a lejárt szünet már nem hiba (a következő keresés újra a Brave-vel megy)
  if (st.until && st.until < Date.now()) return { brave: { ok: true } };
  return { brave: { ok: false, ...st } };
}

async function brave(q, key, count) {
  if (!(await chrome.permissions.contains(BRAVE_ORIGIN))) {
    await braveFailWith('perm', T('bg.perm'));
  }
  const until = (await chrome.storage.local.get(BRAVE_BLOCK_KEY))[BRAVE_BLOCK_KEY] || 0;
  if (Date.now() < until) {
    const st = (await chrome.storage.local.get(BRAVE_STATUS_KEY))[BRAVE_STATUS_KEY];
    throw braveError(st?.kind || 'rate', st?.msg || T('bg.pause'), until);
  }
  const mk = q + '|' + count;
  if (braveMem.has(mk)) return braveMem.get(mk);
  let res;
  try {
    res = await braveFetch(q, key, count, braveLocale);
    if (res.status === 429 && (Number(res.headers.get('retry-after')) || 1) <= 3) {
      // csak a másodperces korlát – egyszer, kis szünet után újrapróbáljuk
      const body = await res.clone().json().catch(() => ({}));
      if (!isQuota(res, body)) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await braveFetch(q, key, count, braveLocale);
      }
    }
  } catch (e) {
    await braveFailWith('error', T('bg.network'));
  }
  if (res.status === 422) {
    const err = await braveErr(res);
    if (err.auth) await braveFailWith('key', T('bg.keyInvalid', err.code), Date.now() + KEY_ERR_PAUSE_S * 1000);
    // nem a kulcs a hiba, hanem egy paraméter (pl. az ország/nyelv nem támogatott) → világszintű keresés nyelvszűrő nélkül
    if (braveLocale) {
      braveLocale = false;
      res = await braveFetch(q, key, count, false);
      if (res.status === 422) await braveFailWith('error', 'Brave 422: ' + (await braveErr(res)).detail);
    } else await braveFailWith('error', 'Brave 422: ' + err.detail);
  }
  if (res.status === 429) {
    const body = await res.json().catch(() => ({}));
    if (isQuota(res, body)) {
      const sec = monthlyReset(res) || Number(res.headers.get('retry-after')) || 24 * 3600;
      const u = Date.now() + Math.min(sec, 32 * 24 * 3600) * 1000;
      await braveFailWith('quota', T('bg.quota', huDate(u)), u);
    }
    const sec = Math.min(Number(res.headers.get('retry-after')) || 60, 3600);
    await braveFailWith('rate', T('bg.rate', Math.ceil(sec / 60)), Date.now() + sec * 1000);
  }
  if (res.status === 401 || res.status === 403 || res.status === 402) {
    const err = await braveErr(res);
    await braveFailWith(res.status === 402 ? 'quota' : 'key', T('bg.keyUnusable', res.status + (err.code ? ', ' + err.code : '')), Date.now() + KEY_ERR_PAUSE_S * 1000);
  }
  if (!res.ok) await braveFailWith('error', 'Brave hiba (' + res.status + ')');
  const data = await res.json();
  // sikeres válasz: ha ez volt a havi keret utolsó lekérdezése, előre jelezzük (a többi étel már tartalékból jön)
  const rem = rlPair(res, 'x-ratelimit-remaining');
  if (rem.length > 1 && rem[rem.length - 1] <= 0) {
    const u = Date.now() + Math.min(monthlyReset(res) || 24 * 3600, 32 * 24 * 3600) * 1000;
    await chrome.storage.local.set({ [BRAVE_BLOCK_KEY]: u });
    await setBraveStatus({ src: 'Brave', kind: 'quota', msg: T('bg.quota', huDate(u)), until: u });
  } else await setBraveStatus(null);
  if (data?.extra?.might_be_offensive) return [];
  const list = (data.results || [])
    .filter((it) => /^https:\/\//.test(it.thumbnail?.src || ''))
    .map((it) => {
      const host = it.meta_url?.hostname || it.source || '';
      return {
        thumb: it.thumbnail.src, // a Brave saját proxyján át (imgs.search.brave.com) – a forrásoldal nem látja a gyereket
        big: it.thumbnail.src,
        page: /^https?:\/\//.test(it.url || '') ? it.url : '',
        author: host || 'ismeretlen',
        license: 'csak személyes használatra',
        licenseUrl: '',
        source: 'Brave képkeresés: ' + (host || 'ismeretlen oldal'),
        via: 'Brave',
        confidence: it.confidence,
        text: (it.title || '') + ' ' + q,
      };
    });
  braveMem.set(mk, list);
  if (braveMem.size > 200) braveMem.delete(braveMem.keys().next().value);
  return list;
}
async function braveTest(key) {
  // a beállítások oldal „Kulcs kipróbálása” gombja – egy ártalmatlan próbakeresés
  // új / javított kulcsnál a korábbi hiba és szünet ne akadályozza a próbát
  await chrome.storage.local.remove([BRAVE_BLOCK_KEY, BRAVE_STATUS_KEY]);
  braveMem.clear();
  const r = await brave('paradicsomleves', key, 3);
  return { ok: true, n: r.length, thumb: r[0]?.thumb || '' };
}

// ---------- Pexels (opcionális) ----------
async function pexels(q, key) {
  const granted = await chrome.permissions.contains({ origins: ['https://api.pexels.com/*'] });
  if (!granted) return null;
  const u = new URL('https://api.pexels.com/v1/search');
  u.search = new URLSearchParams({ query: q, per_page: '10' });
  const res = await fetch(u, { credentials: 'omit', headers: { Authorization: key } });
  if (!res.ok) throw new Error('Pexels ' + res.status);
  const data = await res.json();
  return (data.photos || []).filter((ph) => ph.src?.medium).map((ph) => ({
    thumb: ph.src.medium, big: ph.src.large || ph.src.medium, page: ph.url, author: ph.photographer || 'ismeretlen',
    license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
    source: 'Pexels', via: 'Pexels', text: (ph.alt || '') + ' ' + q,
  }));
}
