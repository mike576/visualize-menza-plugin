// Kétnyelvű felület (magyar / English). A content script, a beállítások oldal és a service worker is használja.
// A nyelv a beállításoknál választható (uiLang: 'auto' | 'hu' | 'en'); 'auto' = a Chrome felületének nyelve.
// Az ételnevek az e-menza oldalról magyarul jönnek – azokat nem fordítjuk, angol módban csak egy angol
// megfelelőt írunk alájuk.
(function (root) {
  const M = {
    hu: {
      // panel
      brand: 'Orchidea menza',
      today: 'Mai menü',
      menuWord: 'menü',
      badgeTitle: 'Az egér a(z) „{0}” menü fölött áll',
      foot: 'Kattints egy képre a nagyításhoz vagy egy jobb kép választásához. A képek tájékoztató jellegűek. 😊',
      'meal.Reggeli': 'Reggeli', 'meal.Tízórai': 'Tízórai', 'meal.Ebéd': 'Ebéd', 'meal.Uzsonna': 'Uzsonna', 'meal.Vacsora': 'Vacsora',
      // figyelmeztetések
      'why.quota': 'Elfogyott a Brave keresési kerete',
      'why.rate': 'A Brave most túl sok kérést kapott',
      'why.key': 'A Brave nem fogadta el a kulcsot',
      'why.perm': 'A Brave-hez nincs engedély',
      'why.error': 'A Brave keresés most nem működött',
      worksAgain: ' (újra működik: {0})',
      fallbackNote: ' A képek most tartalék forrásból jönnek (szótár, Wikimedia), ezért pontatlanabbak lehetnek.',
      // kártyák
      noSearch: '⚠ nem ment a keresés',
      searchFailedClick: 'a keresés nem működött – kattints',
      noImageClick: 'nincs kép – kattints és keress',
      fallbackTag: '⚠ tartalék kép',
      fallbackTagTitle: 'A Brave keresés nem működött, ezért ez tartalék kép. {0}',
      approx: 'hasonló kép',
      zoomTitle: 'Kattints rá – nagyobb kép és más képek közül választhatsz',
      source: 'ℹ️ forrás',
      creditTitle: 'Forrás: {0}\nSzerző: {1}\nLicenc: {2}',
      badTitle: 'Nem jó ez a kép? Kérj másikat!',
      glossTitle: 'Az étel angol neve (tájékoztató fordítás)',
      // képválasztó
      close: 'Bezárás (Esc)',
      okBtn: '✓ Ez legyen a kép!',
      saved: '✓ Elmentve!',
      pickBetter: 'Nem ez az? Válassz jobbat:',
      searching: 'Képek keresése… 🔎',
      searchPh: 'Keress rá másképp (pl. brokkolileves, chicken stew)',
      searchBtn: '🔍 Keresés',
      googleLink: '🔎 Keresés a Google Képekben',
      googleTitle: 'Új lapon megnyitja a Google Képeket (biztonságos keresés bekapcsolva). Csak az étel neve megy át.',
      dropHint: '📋 Találtál jobbat? Jobb klikk a képen → „Kép másolása”, aztán itt nyomj Ctrl+V-t (Macen ⌘+V), vagy húzd ide a képet.',
      ownTitle: 'Saját kép (szülőknek):',
      ownBad: 'Ezt nem tudtam képként beolvasni. Próbáld a „Kép másolása” menüponttal. 🙂',
      ownOk: '✓ Beillesztve. Ha jó, nyomd meg fent: „Ez legyen a kép!”',
      altsBraveFail: '⚠️ A Brave keresés nem működött ({0}). Most csak a szabad képtárak találatai látszanak.',
      unknownError: 'ismeretlen hiba',
      altsOffline: 'Most nem érhető el a képkereső, próbáld később. 🙂',
      altsNone: 'A szabad képtárakban nincs jó kép erre az ételre. Próbálj más szót, vagy illessz be saját képet (lent). 🙂',
      // háttér (Brave állapot)
      'bg.perm': 'Brave: nincs engedély az api.search.brave.com eléréséhez – a beállításoknál nyomd meg újra a Mentést',
      'bg.pause': 'Brave szünet',
      'bg.network': 'Brave: nem érhető el (hálózati hiba)',
      'bg.keyInvalid': 'Brave: a kulcsot nem fogadta el ({0}). Ellenőrizd, hogy a teljes kulcsot másoltad-e be, szóköz nélkül.',
      'bg.quota': 'Elfogyott a Brave keresési kerete, újra működik: {0}',
      'bg.rate': 'A Brave most túl sok kérést kapott, {0} perc múlva újrapróbálja',
      'bg.keyUnusable': 'Brave: a kulcs nem használható ({0})',
      // beállítások
      'opt.title': 'Menza Képek – beállítások',
      'opt.langH': 'Nyelv / Language',
      'opt.langAuto': 'Automatikus (a Chrome nyelve szerint)',
      'opt.langNote': 'A bővítmény felületének nyelve. Az ételnevek az e-menza oldalról magyarul jönnek; angol módban mindegyik alatt megjelenik az angol neve is.',
      'opt.privacyH': 'Adatvédelem',
      'opt.privacy': 'A bővítmény nem gyűjt és nem küld személyes adatot. A képkereséshez csak az étel neve (pl. „paradicsomleves”) vagy annak angol keresőkifejezése (pl. „broccoli cream soup”) megy ki az Openverse / Wikimedia Commons / Wikipédia / (opcionálisan) Brave Search és Pexels felé. Nincs saját szerver, nincs statisztika, nincs reklám. A megtalált képek címét csak ezen a gépen tároljuk.',
      'opt.onlineH': 'Online képkeresés',
      'opt.online': 'Keressen képet az interneten (Openverse, Wikimedia Commons, Wikipédia), ha a beépített szótárban nincs',
      'opt.onlineNote': 'Kikapcsolva csak a beépített szótár képei jelennek meg.',
      'opt.braveH': 'Brave Search képkereső (ajánlott, saját kulccsal)',
      'opt.brave1': 'A Google-höz hasonló, valódi ételfotókat ad (receptoldalak képei). Másold ide a Brave Search API-kulcsodat ({0}), majd nyomd meg a <b>Mentés</b> gombot. A Chrome ekkor engedélyt kér az <code>api.search.brave.com</code> eléréséhez – ezt engedélyezd.',
      'opt.brave2': 'A kulcs csak ezen a gépen tárolódik, sehová máshová nem kerül. A Brave felé csak az étel neve megy (pl. „rakott kelkáposzta”). A Brave-képek a receptoldalak fotói, ezért „csak személyes használatra” jelölést kapnak. Egy étel első keresése 1 lekérdezés; utána a gépen megjegyzett kép jelenik meg, így havonta jellemzően néhány tucat lekérdezés fogy.',
      'opt.braveKeyPh': 'Brave Search API-kulcs',
      'opt.save': 'Mentés',
      'opt.test': 'Kulcs kipróbálása',
      'opt.remove': 'Törlés',
      'opt.pexelsH': 'Pexels (nem kötelező)',
      'opt.pexels': 'Ha van saját ingyenes Pexels API-kulcsod, itt megadhatod. Mentéskor a Chrome engedélyt kér az api.pexels.com eléréséhez.',
      'opt.pexelsKeyPh': 'Pexels API-kulcs',
      'opt.cacheH': 'Gyorsítótár',
      'opt.clearCache': 'Gyorsítótár és tiltott képek törlése',
      'opt.cacheNote': 'A kézzel választott képek (✓) megmaradnak.',
      'opt.shareH': 'Saját képválasztások megosztása',
      'opt.share': 'Ha a menüben egy képre kattintva jobbat választottál, az itt elmenthető egy fájlba, és egy másik gépen (pl. testvér, osztálytárs) betölthető. A fájl csak ételneveket és képcímeket tartalmaz, személyes adatot nem.',
      'opt.export': 'Választásaim mentése fájlba',
      'opt.import': 'Választások betöltése fájlból',
      'opt.keySaved': 'Kulcs elmentve – a Brave képkereső be van kapcsolva.',
      'opt.braveDown': '⚠️ A Brave keresés most nem működik: {0}. Addig a képek tartalék forrásból jönnek (szótár, Wikimedia), és a panelen „tartalék kép” jelölést kapnak.',
      'opt.cacheInfo': 'Elmentett képek száma: {0}, ebből saját választás: {1}.',
      'opt.ovBlocked': ' Az Openverse napi névtelen kerete elfogyott, {0}-ig a Wikimedia Commons keres helyette.',
      'opt.pexelsNoPerm': 'Engedély nélkül a Pexels nem használható.',
      'opt.savedOk': 'Elmentve ✔',
      'opt.removed': 'Törölve.',
      'opt.testing': 'Próbakeresés: „paradicsomleves”…',
      'opt.failed': 'Nem sikerült: {0}',
      'opt.works': 'Működik ✔ ({0} találat a próbakeresésre)',
      'opt.savedReload': ' – elmentve. Töltsd újra az e-menza oldalt (F5).',
      'opt.pasteFirst': 'Előbb másold be a kulcsot.',
      'opt.braveNoPerm': 'Engedély nélkül a Brave képkereső nem használható.',
      'opt.braveNoPermTest': 'Engedély nélkül nem próbálható ki.',
      'opt.braveRemoved': 'Törölve. Ezután csak a szabad képtárakban keres.',
      'opt.noPicks': 'Még nincs saját képválasztás.',
      'opt.picksSaved': '{0} választás elmentve.',
      'opt.picksLoaded': '{0} választás betöltve ✔',
      'opt.badFile': 'Ez a fájl nem olvasható be.',
      'opt.actionTitle': 'Menza Képek – beállítások',
    },
    en: {
      brand: 'Orchidea canteen',
      today: "Today's menu",
      menuWord: 'menu',
      badgeTitle: 'The mouse is over menu “{0}”',
      foot: 'Click a picture to enlarge it or to choose a better one. Pictures are for illustration only. 😊',
      'meal.Reggeli': 'Breakfast', 'meal.Tízórai': 'Morning snack', 'meal.Ebéd': 'Lunch', 'meal.Uzsonna': 'Afternoon snack', 'meal.Vacsora': 'Dinner',
      'why.quota': 'The Brave search quota is used up',
      'why.rate': 'Brave is getting too many requests right now',
      'why.key': 'Brave did not accept the key',
      'why.perm': 'No permission to use Brave',
      'why.error': 'Brave search did not work just now',
      worksAgain: ' (works again: {0})',
      fallbackNote: ' Pictures now come from backup sources (dictionary, Wikimedia), so they may be less accurate.',
      noSearch: '⚠ search failed',
      searchFailedClick: 'search did not work – click',
      noImageClick: 'no picture – click to search',
      fallbackTag: '⚠ backup picture',
      fallbackTagTitle: 'Brave search did not work, so this is a backup picture. {0}',
      approx: 'similar picture',
      zoomTitle: 'Click – see a bigger picture and choose from others',
      source: 'ℹ️ source',
      creditTitle: 'Source: {0}\nAuthor: {1}\nLicence: {2}',
      badTitle: 'Wrong picture? Ask for another one!',
      glossTitle: 'English name of the dish (approximate translation)',
      close: 'Close (Esc)',
      okBtn: '✓ Use this picture!',
      saved: '✓ Saved!',
      pickBetter: 'Not this one? Choose a better one:',
      searching: 'Searching for pictures… 🔎',
      searchPh: 'Search differently (e.g. broccoli soup, brokkolileves)',
      searchBtn: '🔍 Search',
      googleLink: '🔎 Search Google Images',
      googleTitle: 'Opens Google Images in a new tab (SafeSearch on). Only the dish name is sent.',
      dropHint: '📋 Found a better one? Right-click the picture → “Copy image”, then press Ctrl+V here (⌘+V on Mac), or drag the picture here.',
      ownTitle: 'Your own picture (for parents):',
      ownBad: 'I could not read this as a picture. Try the “Copy image” menu item. 🙂',
      ownOk: '✓ Pasted. If it looks right, press “Use this picture!” above.',
      altsBraveFail: '⚠️ Brave search did not work ({0}). Only results from free image libraries are shown now.',
      unknownError: 'unknown error',
      altsOffline: 'The image search is not available right now, please try later. 🙂',
      altsNone: 'The free image libraries have no good picture of this dish. Try another word, or paste your own picture (below). 🙂',
      'bg.perm': 'Brave: no permission to access api.search.brave.com – press Save again in the settings',
      'bg.pause': 'Brave paused',
      'bg.network': 'Brave: not reachable (network error)',
      'bg.keyInvalid': 'Brave: the key was not accepted ({0}). Check that you copied the whole key, without spaces.',
      'bg.quota': 'The Brave search quota is used up, works again: {0}',
      'bg.rate': 'Brave is getting too many requests, retrying in {0} min',
      'bg.keyUnusable': 'Brave: the key cannot be used ({0})',
      'opt.title': 'Menza Pictures – settings',
      'opt.langH': 'Language / Nyelv',
      'opt.langAuto': 'Automatic (follow Chrome’s language)',
      'opt.langNote': 'The language of the extension. Dish names come from the e-menza site in Hungarian; in English mode each one also shows its English name.',
      'opt.privacyH': 'Privacy',
      'opt.privacy': 'The extension does not collect or send any personal data. For the image search, only the dish name (e.g. “paradicsomleves”) or its English search phrase (e.g. “broccoli cream soup”) is sent to Openverse / Wikimedia Commons / Wikipedia / (optionally) Brave Search and Pexels. No own server, no statistics, no ads. The addresses of found pictures are stored only on this computer.',
      'opt.onlineH': 'Online image search',
      'opt.online': 'Search the internet for pictures (Openverse, Wikimedia Commons, Wikipedia) when the built-in dictionary has none',
      'opt.onlineNote': 'When off, only pictures from the built-in dictionary are shown.',
      'opt.braveH': 'Brave Search image search (recommended, your own key)',
      'opt.brave1': 'Gives real food photos, similar to Google (pictures from recipe sites). Paste your Brave Search API key here ({0}), then press <b>Save</b>. Chrome will ask for permission to access <code>api.search.brave.com</code> – please allow it.',
      'opt.brave2': 'The key is stored only on this computer and goes nowhere else. Only the dish name is sent to Brave (e.g. “rakott kelkáposzta”). Brave pictures are photos from recipe sites, so they are marked “personal use only”. The first search for a dish uses 1 query; after that the stored picture is shown, so a month typically uses a few dozen queries.',
      'opt.braveKeyPh': 'Brave Search API key',
      'opt.save': 'Save',
      'opt.test': 'Test key',
      'opt.remove': 'Remove',
      'opt.pexelsH': 'Pexels (optional)',
      'opt.pexels': 'If you have your own free Pexels API key, you can enter it here. On saving, Chrome asks for permission to access api.pexels.com.',
      'opt.pexelsKeyPh': 'Pexels API key',
      'opt.cacheH': 'Cache',
      'opt.clearCache': 'Clear cache and blocked pictures',
      'opt.cacheNote': 'Pictures you chose by hand (✓) are kept.',
      'opt.shareH': 'Share your picture choices',
      'opt.share': 'If you clicked a picture in the menu and chose a better one, you can save your choices to a file here and load them on another computer (e.g. a sibling’s or classmate’s). The file contains only dish names and picture addresses, no personal data.',
      'opt.export': 'Save my choices to a file',
      'opt.import': 'Load choices from a file',
      'opt.keySaved': 'Key saved – Brave image search is on.',
      'opt.braveDown': '⚠️ Brave search is not working right now: {0}. Until then pictures come from backup sources (dictionary, Wikimedia) and are marked “backup picture” in the panel.',
      'opt.cacheInfo': 'Stored pictures: {0}, of which chosen by you: {1}.',
      'opt.ovBlocked': ' The daily anonymous Openverse quota is used up; until {0}, Wikimedia Commons searches instead.',
      'opt.pexelsNoPerm': 'Pexels cannot be used without permission.',
      'opt.savedOk': 'Saved ✔',
      'opt.removed': 'Removed.',
      'opt.testing': 'Test search: “paradicsomleves” (tomato soup)…',
      'opt.failed': 'Failed: {0}',
      'opt.works': 'Works ✔ ({0} results for the test search)',
      'opt.savedReload': ' – saved. Reload the e-menza page (F5).',
      'opt.pasteFirst': 'Paste the key first.',
      'opt.braveNoPerm': 'Brave image search cannot be used without permission.',
      'opt.braveNoPermTest': 'Cannot be tested without permission.',
      'opt.braveRemoved': 'Removed. From now on only free image libraries are searched.',
      'opt.noPicks': 'You have not chosen any pictures yet.',
      'opt.picksSaved': '{0} choices saved.',
      'opt.picksLoaded': '{0} choices loaded ✔',
      'opt.badFile': 'This file cannot be loaded.',
      'opt.actionTitle': 'Menza Pictures – settings',
    },
  };

  // A tárolt (gyorsítótárban lévő) képadatok magyar címkéi – megjelenítéskor fordítjuk őket.
  const DATA_EN = {
    'saját választás': 'your choice',
    'szótár': 'dictionary',
    'általános kép': 'general picture',
    'Wikipédia': 'Wikipedia',
    'csak személyes használatra': 'personal use only',
    'saját választás, csak személyes használatra': 'your choice, personal use only',
    'lásd forrás': 'see source',
    'ismeretlen': 'unknown',
    'ismeretlen szerző': 'unknown author',
    'saját beillesztés': 'pasted by you',
    'saját kép': 'own picture',
  };
  const PREFIX_EN = [
    ['Brave képkeresés: ', 'Brave image search: '], ['Wikipédia: ', 'Wikipedia: '], ['saját kép: ', 'own picture: '],
    ['ismeretlen oldal', 'unknown site'],
  ];

  let lang = 'hu';
  const uiLangOfBrowser = () => {
    try { return (chrome.i18n.getUILanguage() || navigator.language || 'hu').toLowerCase(); } catch { return 'hu'; }
  };
  /** 'auto' | 'hu' | 'en' → 'hu' | 'en' */
  function resolve(pref) {
    if (pref === 'hu' || pref === 'en') return pref;
    return uiLangOfBrowser().startsWith('hu') ? 'hu' : 'en';
  }
  function setLang(pref) { lang = resolve(pref); return lang; }
  function t(key, ...args) {
    const s = (M[lang] && M[lang][key]) ?? M.hu[key] ?? key;
    return s.replace(/\{(\d)\}/g, (_, i) => (args[i] != null ? String(args[i]) : ''));
  }
  /** Tárolt magyar címkék (forrás, licenc, „via”) fordítása angol módban. */
  function data(s) {
    if (lang !== 'en' || !s) return s;
    if (DATA_EN[s]) return DATA_EN[s];
    let out = String(s);
    for (const [hu, en] of PREFIX_EN) out = out.split(hu).join(en);
    return out;
  }
  // „01-08 P” → „01-08 Fri” angol módban (az e-menza magyar napjelölései)
  const DAYS_EN = { H: 'Mon', K: 'Tue', SZE: 'Wed', SZ: 'Wed', CS: 'Thu', P: 'Fri', SZO: 'Sat', V: 'Sun' };
  function day(label) {
    if (lang !== 'en' || !label) return label;
    return String(label).replace(/^(\d{2}-\d{2})\s+([A-ZÁÉÍÓÖŐÚÜŰ]{1,3})$/i, (m, d, w) => (DAYS_EN[w.toUpperCase()] ? d + ' ' + DAYS_EN[w.toUpperCase()] : m));
  }
  const locale = () => (lang === 'en' ? 'en-GB' : 'hu-HU');
  const date = (ms, opts) => new Date(ms).toLocaleDateString(locale(), opts || { month: 'long', day: 'numeric' });
  const dateTime = (ms) => new Date(ms).toLocaleString(locale());
  /** Betölti a mentett nyelvi beállítást (chrome.storage), és figyeli a változását. */
  async function init(onChange) {
    try {
      const { uiLang } = await chrome.storage.local.get('uiLang');
      setLang(uiLang || 'auto');
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && 'uiLang' in ch) { setLang(ch.uiLang.newValue || 'auto'); if (onChange) onChange(lang); }
      });
    } catch { setLang('auto'); }
    return lang;
  }

  const api = { t, data, day, setLang, resolve, init, date, dateTime, locale, get lang() { return lang; }, MESSAGES: M };
  root.MenzaI18n = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
