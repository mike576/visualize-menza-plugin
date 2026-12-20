const $ = (id) => document.getElementById(id);
const PEXELS = { origins: ['https://api.pexels.com/*'] };

async function load() {
  const s = await chrome.storage.local.get(['useOnline', 'pexelsKey', 'imgCache', 'openverseBlockedUntil']);
  $('useOnline').checked = s.useOnline !== false;
  $('pexelsKey').value = s.pexelsKey || '';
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

$('clearCache').addEventListener('click', async () => {
  // a kézzel választott képeket megtartjuk
  const { imgCache = {} } = await chrome.storage.local.get('imgCache');
  const keep = Object.fromEntries(Object.entries(imgCache).filter(([, v]) => v.pinned));
  await chrome.storage.local.remove(['bannedUrls', 'openverseBlockedUntil', 'wikiBlockedUntil']);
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
