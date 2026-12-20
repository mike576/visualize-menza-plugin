const $ = (id) => document.getElementById(id);
const PEXELS = { origins: ['https://api.pexels.com/*'] };
const BRAVE = { origins: ['https://api.search.brave.com/*'] };

async function load() {
  const s = await chrome.storage.local.get(['useOnline', 'pexelsKey', 'braveKey', 'imgCache', 'openverseBlockedUntil']);
  $('useOnline').checked = s.useOnline !== false;
  $('pexelsKey').value = s.pexelsKey || '';
  $('braveKey').value = s.braveKey || '';
  if (s.braveKey && !$('braveMsg').textContent) $('braveMsg').textContent = 'Kulcs elmentve – a Brave képkereső be van kapcsolva.';
  // ha a Brave keresés nem működik (pl. elfogyott a keret), azt itt is kiírjuk
  const st = await chrome.runtime.sendMessage({ type: 'status' }).catch(() => null);
  const w = $('braveWarn');
  if (st?.brave && !st.brave.ok) {
    w.textContent = '⚠️ A Brave keresés most nem működik: ' + (st.brave.msg || 'ismeretlen hiba').replace(/\.$/, '') +
      '. Addig a képek tartalék forrásból jönnek (szótár, Wikimedia), és a panelen „tartalék kép” jelölést kapnak.';
    w.style.display = 'block';
  } else w.style.display = 'none';
  const vals = Object.values(s.imgCache || {});
  const n = vals.filter((v) => !v.none).length;
  const picked = vals.filter((v) => v.pinned).length;
  let info = `Elmentett képek száma: ${n}, ebből saját választás: ${picked}.`;
  if ((s.openverseBlockedUntil || 0) > Date.now()) {
    info += ` Az Openverse napi névtelen kerete elfogyott, ${new Date(s.openverseBlockedUntil).toLocaleString('hu-HU')}-ig a Wikimedia Commons keres helyette.`;
  }
  $('cacheInfo').textContent = info;
}

$('useOnline').addEventListener('change', (e) => chrome.storage.local.set({ useOnline: e.target.checked }));

$('savePexels').addEventListener('click', async () => {
  const key = $('pexelsKey').value.trim();
  if (!key) return;
  const granted = await chrome.permissions.request(PEXELS);
  if (!granted) { $('pexelsMsg').textContent = 'Engedély nélkül a Pexels nem használható.'; return; }
  await chrome.storage.local.set({ pexelsKey: key });
  $('pexelsMsg').textContent = 'Elmentve ✔';
});

$('removePexels').addEventListener('click', async () => {
  await chrome.storage.local.remove('pexelsKey');
  await chrome.permissions.remove(PEXELS).catch(() => {});
  $('pexelsKey').value = '';
  $('pexelsMsg').textContent = 'Törölve.';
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
  $('braveMsg').textContent = 'Próbakeresés: „paradicsomleves”…';
  const r = await chrome.runtime.sendMessage({ type: 'braveTest', key });
  if (!r?.ok) { $('braveMsg').textContent = 'Nem sikerült: ' + (r?.error || 'ismeretlen hiba'); load(); return false; }
  $('braveMsg').textContent = `Működik ✔ (${r.n} találat a próbakeresésre)`;
  if (r.thumb) { $('braveImg').src = r.thumb; $('braveImg').style.display = 'block'; }
  load();
  return true;
}
$('saveBrave').addEventListener('click', async () => {
  const key = cleanKey($('braveKey').value);
  if (!key) { $('braveMsg').textContent = 'Előbb másold be a kulcsot.'; return; }
  const granted = await chrome.permissions.request(BRAVE);
  if (!granted) { $('braveMsg').textContent = 'Engedély nélkül a Brave képkereső nem használható.'; return; }
  await chrome.storage.local.set({ braveKey: key, useOnline: true });
  $('useOnline').checked = true;
  await clearAutoCache();
  if (await testBrave(key)) $('braveMsg').textContent += ' – elmentve. Töltsd újra az e-menza oldalt (F5).';
  load();
});
$('testBrave').addEventListener('click', async () => {
  const key = cleanKey($('braveKey').value);
  if (!key) { $('braveMsg').textContent = 'Előbb másold be a kulcsot.'; return; }
  if (!(await chrome.permissions.request(BRAVE))) { $('braveMsg').textContent = 'Engedély nélkül nem próbálható ki.'; return; }
  testBrave(key);
});
$('removeBrave').addEventListener('click', async () => {
  await chrome.storage.local.remove(['braveKey', 'braveBlockedUntil', 'braveStatus']);
  await chrome.permissions.remove(BRAVE).catch(() => {});
  $('braveKey').value = '';
  $('braveImg').style.display = 'none';
  $('braveMsg').textContent = 'Törölve. Ezután csak a szabad képtárakban keres.';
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
  if (!n) { $('pickMsg').textContent = 'Még nincs saját képválasztás.'; return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = 'menza-kepek-valasztasok.json';
  a.click();
  $('pickMsg').textContent = `${n} választás elmentve.`;
});
$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 2_000_000) throw new Error('túl nagy');
    const n = await chrome.runtime.sendMessage({ type: 'importPicks', data: JSON.parse(await f.text()) });
    $('pickMsg').textContent = `${n} választás betöltve ✔`;
    load();
  } catch {
    $('pickMsg').textContent = 'Ez a fájl nem olvasható be.';
  }
  e.target.value = '';
});

load();
