const $ = (id) => document.getElementById(id);
const PEXELS = { origins: ['https://api.pexels.com/*'] };
const BRAVE = { origins: ['https://api.search.brave.com/*'] };
const I = self.MenzaI18n;
const T = I.t;
const BRAVE_LINK = '<a href="https://api-dashboard.search.brave.com/app/keys" target="_blank" rel="noopener">api-dashboard.search.brave.com → API Keys</a>';

// a statikus szövegek a választott nyelven
function applyLang() {
  document.documentElement.lang = I.lang;
  for (const e of document.querySelectorAll('[data-i18n]')) e.textContent = T(e.dataset.i18n);
  for (const e of document.querySelectorAll('[data-i18n-html]')) e.innerHTML = T(e.dataset.i18nHtml, BRAVE_LINK); // saját, statikus szöveg
  for (const e of document.querySelectorAll('[data-i18n-ph]')) e.placeholder = T(e.dataset.i18nPh);
  for (const id of ['braveMsg', 'pexelsMsg', 'pickMsg']) $(id).textContent = '';
}
$('uiLang').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ uiLang: e.target.value });
  I.setLang(e.target.value);
  applyLang();
  load();
});

async function load() {
  const s = await chrome.storage.local.get(['useOnline', 'pexelsKey', 'braveKey', 'imgCache', 'openverseBlockedUntil', 'uiLang']);
  $('uiLang').value = s.uiLang || 'auto';
  $('useOnline').checked = s.useOnline !== false;
  $('pexelsKey').value = s.pexelsKey || '';
  $('braveKey').value = s.braveKey || '';
  if (s.braveKey && !$('braveMsg').textContent) $('braveMsg').textContent = T('opt.keySaved');
  // ha a Brave keresés nem működik (pl. elfogyott a keret), azt itt is kiírjuk
  const st = await chrome.runtime.sendMessage({ type: 'status' }).catch(() => null);
  const w = $('braveWarn');
  if (st?.brave && !st.brave.ok) {
    w.textContent = T('opt.braveDown', (st.brave.msg || T('unknownError')).replace(/\.$/, ''));
    w.style.display = 'block';
  } else w.style.display = 'none';
  const vals = Object.values(s.imgCache || {});
  const n = vals.filter((v) => !v.none).length;
  const picked = vals.filter((v) => v.pinned).length;
  let info = T('opt.cacheInfo', n, picked);
  if ((s.openverseBlockedUntil || 0) > Date.now()) {
    info += T('opt.ovBlocked', I.dateTime(s.openverseBlockedUntil));
  }
  $('cacheInfo').textContent = info;
}

$('useOnline').addEventListener('change', (e) => chrome.storage.local.set({ useOnline: e.target.checked }));

$('savePexels').addEventListener('click', async () => {
  const key = $('pexelsKey').value.trim();
  if (!key) return;
  const granted = await chrome.permissions.request(PEXELS);
  if (!granted) { $('pexelsMsg').textContent = T('opt.pexelsNoPerm'); return; }
  await chrome.storage.local.set({ pexelsKey: key });
  $('pexelsMsg').textContent = T('opt.savedOk');
});

$('removePexels').addEventListener('click', async () => {
  await chrome.storage.local.remove('pexelsKey');
  await chrome.permissions.remove(PEXELS).catch(() => {});
  $('pexelsKey').value = '';
  $('pexelsMsg').textContent = T('opt.removed');
});

// ---------- Brave ----------
// beillesztéskor gyakran bekerül szóköz, sortörés, idézőjel vagy láthatatlan karakter
const cleanKey = (v) => String(v || '').replace(/[\s\u200B-\u200D\uFEFF"'`]/g, '');
async function clearAutoCache() {
  // az automatikusan talált képeket újrakeressük a Brave-vel; a kézzel választottak (✓) maradnak
  const { imgCache = {} } = await chrome.storage.local.get('imgCache');
  const keep = Object.fromEntries(Object.entries(imgCache).filter(([, v]) => v.pinned));
  await chrome.storage.local.set({ imgCache: keep });
}
async function testBrave(key) {
  $('braveImg').style.display = 'none';
  $('braveMsg').textContent = T('opt.testing');
  const r = await chrome.runtime.sendMessage({ type: 'braveTest', key });
  if (!r?.ok) { $('braveMsg').textContent = T('opt.failed', r?.error || T('unknownError')); load(); return false; }
  $('braveMsg').textContent = T('opt.works', r.n);
  if (r.thumb) { $('braveImg').src = r.thumb; $('braveImg').style.display = 'block'; }
  load();
  return true;
}
$('saveBrave').addEventListener('click', async () => {
  const key = cleanKey($('braveKey').value);
  if (!key) { $('braveMsg').textContent = T('opt.pasteFirst'); return; }
  const granted = await chrome.permissions.request(BRAVE);
  if (!granted) { $('braveMsg').textContent = T('opt.braveNoPerm'); return; }
  await chrome.storage.local.set({ braveKey: key, useOnline: true });
  $('useOnline').checked = true;
  await clearAutoCache();
  if (await testBrave(key)) $('braveMsg').textContent += T('opt.savedReload');
  load();
});
$('testBrave').addEventListener('click', async () => {
  const key = cleanKey($('braveKey').value);
  if (!key) { $('braveMsg').textContent = T('opt.pasteFirst'); return; }
  if (!(await chrome.permissions.request(BRAVE))) { $('braveMsg').textContent = T('opt.braveNoPermTest'); return; }
  testBrave(key);
});
$('removeBrave').addEventListener('click', async () => {
  await chrome.storage.local.remove(['braveKey', 'braveBlockedUntil', 'braveStatus']);
  await chrome.permissions.remove(BRAVE).catch(() => {});
  $('braveKey').value = '';
  $('braveImg').style.display = 'none';
  $('braveMsg').textContent = T('opt.braveRemoved');
});

$('clearCache').addEventListener('click', async () => {
  // a kézzel választott képeket megtartjuk
  const { imgCache = {} } = await chrome.storage.local.get('imgCache');
  const keep = Object.fromEntries(Object.entries(imgCache).filter(([, v]) => v.pinned));
  await chrome.storage.local.remove(['bannedUrls', 'openverseBlockedUntil', 'wikiBlockedUntil', 'braveBlockedUntil', 'braveStatus']);
  await chrome.storage.local.set({ imgCache: keep });
  load();
});

$('exportPicks').addEventListener('click', async () => {
  const data = await chrome.runtime.sendMessage({ type: 'exportPicks' });
  const n = Object.keys(data || {}).length;
  if (!n) { $('pickMsg').textContent = T('opt.noPicks'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = 'menza-kepek-valasztasok.json';
  a.click();
  $('pickMsg').textContent = T('opt.picksSaved', n);
});
$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 2_000_000) throw new Error('túl nagy');
    const n = await chrome.runtime.sendMessage({ type: 'importPicks', data: JSON.parse(await f.text()) });
    $('pickMsg').textContent = T('opt.picksLoaded', n);
    load();
  } catch {
    $('pickMsg').textContent = T('opt.badFile');
  }
  e.target.value = '';
});

I.init().then(() => { applyLang(); load(); });
