# Chrome Web Store – feltöltési csomag (v2.4)

Minden mező szövege bemásolható. A **csomag** a `node tools/build-store.mjs` paranccsal készül (`dist/menza-kepek-2.4.0-webstore.zip`); a közös képtár beállítása (Firebase `projectId` + webes `apiKey`) bele van égetve, így a szülőknek csak a jelszót kell megadniuk. A beállítás a git-be nem kerül (`store/cloud-config.local.json`, gitignore).

## 0. Előfeltételek (egyszer)

1. [Chrome Web Store fejlesztői konzol](https://chrome.google.com/webstore/devconsole) → belépés Google-fiókkal (kétlépcsős azonosítás kell) → egyszeri 5 USD regisztrációs díj.
2. **Kereskedő / nem kereskedő (EU, DSA):** magánszemélyként, ingyenesen → **Non-trader**. Cégként (Tsw Kft.) → Trader, és a cég címe, elérhetősége nyilvánosan megjelenik.
3. **Fiók → Kapcsolattartó e-mail** megadása és ellenőrzése (enélkül nem lehet közzétenni).

## 1. Feltöltés

Konzol → **+ New item** → a `menza-kepek-2.4.0-webstore.zip` feltöltése. A manifestből kitöltődik a név, a leírás és az ikon.

## 2. Store listing fül

**Nyelv:** a manifest alapnyelve magyar → az alap lista magyar. Angol lista: a lap tetején „Add language” → English.

**Category:** Lifestyle (vagy Education) · **Language:** Hungarian

### Rövid leírás (a manifestből jön, nem kell beírni)
- HU: Képekkel mutatja az e-menza ebédmenüjét. Közös, jelszóval védett képtár az osztály szüleinek. Reklám és követés nélkül.
- EN: Shows the e-menza school lunch menu with pictures. Password-protected shared picture library for class parents. No ads or tracking.

### Részletes leírás – magyar

```
Az e-menza rendelőoldalán az ételek nevei csak szövegként, egy felugró ablakban látszanak. A Menza Képek minden ételhez képet mutat, így a gyerekek és a szülők könnyebben választanak.

Mit tud?
• Ha az egeret egy nap „A” vagy „B” gombja, vagy egy már megrendelt nap sávja fölé viszed, a menü alatt megjelenik egy panel az ételek képével.
• Látszik, hogy az A vagy a B menü fölött állsz, illetve hogy a nap már meg van rendelve.
• Minden képnél ott a forrás, a szerző és a licenc.
• Ha a kép nem jó, kattints rá, és válassz jobbat – a választás megmarad.
• Közös képtár az osztály szüleinek: a közös osztályjelszóval belépve amit egy szülő kiválaszt, az mindenkinél megjelenik.
• Magyar és angol felület.

Honnan jönnek a képek?
Beépített szótár szabad licencű képekkel, Wikimedia Commons, Wikipédia, Openverse. Saját kulccsal a Brave Search és a Pexels is bekapcsolható.

Adatvédelem
Nincs reklám, nincs analitika, nincs követés. A képkereséshez csak az étel neve megy ki. A közös képtárba csak ételnév, kép és forrás kerül, név, e-mail vagy a gyerek adata soha. Részletek: https://github.com/mike576/visualize-menza-plugin/blob/main/PRIVACY.md

A bővítményt egy szülő készítette az osztálytársak szüleinek. Nem az e-menza üzemeltetőjének terméke.
```

### Részletes leírás – angol

```
On the e-menza ordering page, dish names only appear as text in a popup. Menza Pictures shows a picture for each dish, so children and parents can choose more easily.

Features
• Hover over a day's "A" or "B" button, or the bar of an already ordered day, and a panel with pictures of the dishes appears below the menu.
• It shows whether you are on menu A or B, or that the day is already ordered.
• Every picture shows its source, author and licence.
• Picture not right? Click it and pick a better one – your choice is remembered.
• Shared library for class parents: signed in with the shared class password, what one parent picks shows up for everyone.
• Hungarian and English interface.

Where do the pictures come from?
A built-in dictionary of free-licence pictures, Wikimedia Commons, Wikipedia, Openverse. With your own key, Brave Search and Pexels can be turned on too.

Privacy
No ads, no analytics, no tracking. Only the dish name is sent for the image search. The shared library only holds dish names, pictures and sources – never a name, an email or any child's data. Details: https://github.com/mike576/visualize-menza-plugin/blob/main/PRIVACY.md

Made by a parent for the parents of a school class. Not a product of the e-menza operator.
```

### Képek
- **Store icon (128×128):** `icons/icon128.png` (a zip-ből automatikusan; ha külön kéri, ezt töltsd fel)
- **Screenshots (1280×800):** `01-panel-A.png`, `02-kepvalaszto.png`, `03-megrendelt-nap-en.png`, `04-beallitasok.png`
- **Small promo tile (440×280):** `promo-440x280.png`
- Marquee (1400×560): nem kötelező, kihagyható.

### Egyéb mezők
- **Official URL:** nincs (üresen hagyható)
- **Homepage URL:** https://github.com/mike576/visualize-menza-plugin
- **Support URL:** https://github.com/mike576/visualize-menza-plugin/issues
- **Mature content:** No

## 3. Privacy fül

### Single purpose
```
Shows the dishes of the e-menza school lunch menu (*.e-menza.hu) with pictures, so children and parents can choose a lunch more easily. Optionally, the parents of one school class can share their picture choices in a password-protected library.
```

### Permission justification

| Engedély | Indoklás (bemásolható) |
|---|---|
| `storage` | Stores settings, the picture cache and the user's own picture choices locally, so a dish's picture is only searched once. |
| `unlimitedStorage` | The local copy of the shared picture library contains downsized pictures; together they can exceed the 10 MB default local storage limit. |
| Host: `https://api.openverse.org/*` | Searches free-licence pictures for a dish name (only the dish name is sent). |
| Host: `https://commons.wikimedia.org/*` | Searches free-licence pictures and their author/licence data on Wikimedia Commons for a dish name. |
| Host: `https://hu.wikipedia.org/*` | Looks up the main picture of the Hungarian Wikipedia article for a dish. |
| Host: `https://firestore.googleapis.com/*` | Reads and writes the password-protected shared picture library of the class (Firebase Firestore REST API). |
| Host: `https://identitytoolkit.googleapis.com/*` | Signs in to the shared library with the class password (Firebase Authentication REST API). |
| Host: `https://securetoken.googleapis.com/*` | Refreshes the Firebase sign-in token, so the user does not have to type the password again. |
| Optional host: `https://api.search.brave.com/*` | Only requested when the user enters their own Brave Search API key: image search for a dish name. |
| Optional host: `https://api.pexels.com/*` | Only requested when the user enters their own Pexels API key: image search for a dish name. |
| Content script: `https://*.e-menza.hu/*` | Reads the dish names from the menu tooltip on the school lunch ordering page and shows the picture panel below it. |

### Remote code
**No, I am not using remote code.** (Minden JavaScript a csomagban van; a Firebase-t sima REST-hívásokkal érjük el, SDK nélkül.)

### Data usage – mit pipálj be

| Kategória | Pipa | Megjegyzés |
|---|---|---|
| Personally identifiable information | ☐ nem | |
| Health information | ☐ nem | |
| Financial and payment information | ☐ nem | |
| **Authentication information** | ☑ igen | a közös osztályjelszó a Firebase Authenticationhöz megy belépéskor; a jelszót nem tároljuk |
| Personal communications | ☐ nem | |
| Location | ☐ nem | |
| Web history | ☐ nem | |
| User activity | ☐ nem | |
| **Website content** | ☑ igen | az e-menza oldal menüjéből az ételnevek a képkeresőkhöz mennek |

A három nyilatkozatot pipáld be:
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://github.com/mike576/visualize-menza-plugin/blob/main/PRIVACY.md`
(Ha a repót privátra állítod, ez a link megszűnik – előtte tedd át máshová.)

## 4. Distribution fül
- **Payments:** Free
- **Visibility:** **Unlisted** (nem nyilvános – csak link birtokában telepíthető)
- **Distribution:** All regions (vagy csak Magyarország)

## 5. Test instructions fül (az átnézőknek)

Felhasználónév / jelszó: **üresen hagyva.** Az „Additional instructions” mezőbe:

```
This extension is for the parents of one school class. Its content script only runs on the e-menza school lunch ordering page (https://*.e-menza.hu/), which requires a parent account of the school, so we cannot provide a test login for that site.

What it does there: when the mouse is over a day's "A"/"B" button (or the bar of an ordered day), the site shows the menu in a tooltip ("Ebéd: Paradicsomleves, Paprikásburgonya, ..."). The extension parses these dish names and shows a panel below the tooltip with a picture for each dish (with source, author and licence). Clicking a picture opens a picker to choose a better one. See the screenshots.

The options page (click the toolbar icon) works without any login: language, online image search, optional Brave Search / Pexels keys.

The "Shared library" section is an optional feature for a closed group of parents: it signs in to a Firebase project with a class password that is shared privately within the class. Without it, the extension works fully with local storage. Privacy policy: https://github.com/mike576/visualize-menza-plugin/blob/main/PRIVACY.md
```

## 6. Beküldés

**Submit for review** → a „Publish automatically after review” maradhat bekapcsolva. Új fejlesztőnél az átnézés jellemzően néhány nap, néha 1–2 hét. Jóváhagyás után a lista linkjét (`https://chromewebstore.google.com/detail/…`) és a jelszót **külön üzenetben** küldd el a szülőknek.

## Frissítés később
1. `manifest.json` → `version` növelése.
2. `node tools/build-store.mjs`
3. Konzol → az elem → **Package → Upload new package** → Submit for review. A szülők automatikusan megkapják.
