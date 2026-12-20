const $ = (id) => document.getElementById(id);
const PEXELS = { origins: ['https://api.pexels.com/*'] };

async function load() {
  const s = await chrome.storage.local.get(['useOnline', 'pexelsKey', 'imgCache', 'openverseBlockedUntil']);
  $('useOnline').checked = s.useOnline !== false;
  $('pexelsKey').value = s.pexelsKey || '';
  const n = Object.values(s.imgCache || {}).filter((v) => !v.none).length;
  let info = `Elmentett képek száma: ${n}.`;
  if ((s.openverseBlockedUntil || 0) > Date.now()) {
    info += ` Az Openverse napi névtelen kerete elfogyott, ${new Date(s.openverseBlockedUntil).toLocaleString('hu-HU')}-ig a Wikipédia keres helyette.`;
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
  await chrome.storage.local.remove(['imgCache', 'bannedUrls']);
  load();
});

load();
