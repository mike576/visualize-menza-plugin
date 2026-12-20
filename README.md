# Menza Képek – Orchidea (Chrome-bővítmény, Manifest V3)

Az e-menza rendelőoldalán (`https://*.e-menza.hu`) amikor a diák egy nap **„A”** vagy **„B”** gombja fölé viszi az egeret,
a menü-tooltip **alatt** megjelenik egy barátságos panel:

- fejlécben egy **orchidea-jel** (saját rajz, ívekből – `assets/logo.svg`), a nap (pl. `01-04 H`) és egy nagy, színes **A** (kék) / **B** (narancs) jelvény,
  amelyből látszik, melyik menü fölött áll az egér;
- alatta az ételek **négyzetes képrácsban**, a nevükkel;
- minden kép alatt **„ℹ️ forrás”** link, a **szerző** és a **licenc**; a 🚫 gombbal rossz kép helyett újat lehet kérni.

**Megrendelt napok (2.3):** ha a nap már meg van rendelve, nincs „A”/„B” gomb, csak egy színes sáv. Erre mutatva is
megjelenik a panel; az A/B jelvény helyett zöld **„✔ Megrendelve”** felirat látszik (angolul „✔ Ordered”), a tooltip
„- megrendelt, kifizetett” állapota pedig nem kerül az ételnevek közé.

> **English:** the extension can also be used in English (since 1.5) – see [English](#english) below.

## 🛒 Chrome Web Store-csomag (új, 2.4)

A szülők a Chrome Web Store „Nem nyilvános” (Unlisted) listájáról egy kattintással telepítik, fejlesztői mód nélkül, és a frissítéseket automatikusan megkapják.

- **Csomag:** `node tools/build-store.mjs` → `dist/menza-kepek-<verzió>-webstore.zip`. A közös képtár beállítását (Firebase `projectId` + webes `apiKey`) beégeti, így a szülőknek csak a jelszót kell megadniuk. A beállítást a `store/cloud-config.local.json` (gitignore) vagy a `MENZA_FB_PROJECT` / `MENZA_FB_APIKEY` változó adja, a repóba nem kerül.
- **Listázás, engedély-indoklások, adathasználati űrlap, tesztelési utasítás:** [`store/LISTING.md`](store/LISTING.md); képernyőképek és promóciós kép: `store/*.png`.
- **Adatvédelmi nyilatkozat:** [`PRIVACY.md`](PRIVACY.md).

## 🔢 Hány gépen fut? (új, 2.1)
- **Névtelen gépszámláló:** belépve naponta legfeljebb egyszer a közös tárba kerül egy véletlen gép-azonosító, a
  bővítmény verziója és az utolsó használat napja. Név, e-mail, IP-cím, gyerekadat nem; a Firestore-szabályok más
  mezőt nem engednek. Csak az admin látja, összesítve (beállítások → **Hány gépen fut?**: összesen, aktív 7/30 nap, verziók).
- **Kikapcsolható:** „Névtelen gépszámlálás” pipa a Közös képtár résznél; kikapcsoláskor a gép bejegyzése törlődik.
- **Chrome Web Store:** a nem nyilvános listázás után a Web Store saját statisztikája is mutatja a telepítéseket.
- A 2.0-s Firestore-szabályokat újra be kell másolni (`firebase/firestore.rules` → Publish).

## ☁️ Közös képtár az osztály szüleinek (2.0)
- **Egy szülő kiválaszt egy képet → az osztály minden szülőjénél az jelenik meg.** A panel minden ételnél a közös
  tárhelyről kéri le a legfrissebb képet (percenként legfeljebb egyszer, csak a változásokat).
- **Jelszóval védett:** közös osztályjelszó (szülő-fiók) és külön admin jelszó. A jelszót a bővítmény nem tárolja,
  csak a Firebase belépési tokenjét; jelszócsere után mindenkinek újra be kell lépnie.
- **Jelölés:** a felhőből jött kép bal felső sarkában **„☁️ közös választás”**, a forrásnál
  **„közös képtár (felhő) · eredeti forrás”**. A csak a gépen lévő saját választás jele továbbra is a zöld ✓.
- **Visszaállítás, zárolás:** az előző kép megmarad (**↩ Előző kép visszaállítása**). Az admin **🔒 zárolhat**
  (a szülők nem írhatják át) és **🗑 törölhet**.
- **Meglévő választások feltöltése:** beállítások → **Saját választásaim feltöltése a közös tárhelyre**. A felhőben
  már meglévő ételt nem írja felül.
- **Beillesztett képek:** ha a „Kép másolása” + Ctrl+V a kép eredeti címét is hozta, csak a link kerül a közös tárba.
  Ha nincs link (2.2-től), a kép helyben kicsinyített JPEG-másolata (legfeljebb kb. 110 KB) kerül fel. Ezek receptoldalak
  fotói: csak a jelszóval védett, zárt szülői csoportban láthatók, „csak személyes használatra” jelöléssel.
- **Tárhely:** Google Firebase (Firestore + Authentication, ingyenes Spark csomag, EU-régió), a hivatalos REST API-n át.
  Saját szerver nincs. Beállítás: [`firebase/SETUP.md`](firebase/SETUP.md); szabályok: [`firebase/firestore.rules`](firebase/firestore.rules).
- **Adat:** csak ételnév, kép-link, forrás, szerző, licenc. Név, e-mail, gyerekadat, IP-napló a bővítmény részéről nincs.

## Nyelv: magyar / English (új, 1.5)
- A beállítások oldal tetején választható: **Automatikus** (a Chrome nyelve szerint), **Magyar** vagy **English**.
- Angol módban a panel, a képválasztó, a figyelmeztetések és a beállítások is angolul jelennek meg.
- Az ételnevek az e-menza oldalról magyarul jönnek, ezeket megtartjuk; angol módban mindegyik alatt dőlt betűvel
  megjelenik az angol megfelelője (a Chrome beépített fordítójából, ha elérhető, különben a bővítmény saját szóelemzőjéből).
- A Chrome bővítménylistájában a név a böngésző nyelve szerint jelenik meg (`_locales/hu`, `_locales/en`).

## Telepítés (fejlesztői mód)
1. Csomagold ki a `menza-kepek.zip`-et egy mappába.
2. Chrome → `chrome://extensions` → jobb felül **Fejlesztői mód** be.
3. **Kicsomagolt bővítmény betöltése** → válaszd ki a mappát (amiben a `manifest.json` van).
4. Nyisd meg az e-menza oldalt, a rendelésnél vidd az egeret egy „A”/„B” gomb fölé.

A bővítmény ikonjára kattintva nyílnak a beállítások (online keresés ki/be, Brave Search- és Pexels-kulcs, gyorsítótár törlése).

## Brave Search képkereső (új, 1.3) – ajánlott
A szabad képtárakban sok magyar menzaételről nincs fotó. A **Brave Search Image API** a Google-höz hasonló,
valódi ételfotókat ad (receptoldalak képei), magyar ételnévre is.

**A kulcs beállítása:**
1. Kattints a bővítmény ikonjára (🧩 → *Menza Képek*) → megnyílik a **beállítások** oldal.
2. A **„Brave Search képkereső”** részben másold be a kulcsot
   ([api-dashboard.search.brave.com → API Keys](https://api-dashboard.search.brave.com/app/keys)).
3. **Mentés** → a Chrome engedélyt kér az `api.search.brave.com` eléréséhez → **Engedélyezés**.
4. A bővítmény lefuttat egy próbakeresést („paradicsomleves”), és megmutatja az első képet. Ha ez megjelenik, a kulcs működik.
5. Töltsd újra az e-menza oldalt (F5). Mentéskor a korábban automatikusan talált képek törlődnek, így újra keres
   (a kézzel választott ✓ képek megmaradnak).

**Hogyan működik:**
- A kulcs **csak a gépen** (`chrome.storage.local`) tárolódik; a repóba, a zip-be és máshová nem kerül.
- A Brave felé csak a keresőszó megy (a magyar ételnév kísérő nélkül, pl. „temesvári csirketokány”),
  `country=HU`, `search_lang=hu`, `safesearch=strict`. Cookie nem megy.
- A képek a Brave saját képproxyján (`imgs.search.brave.com`) át töltődnek, így a receptoldal nem látja a diák gépét.
- A Brave sorrendjét tartjuk meg; csak a gyerekvédelmi / nem-étel szűrőn fennakadó és a `confidence: low` találatokat dobjuk el.
- Egy étel első keresése 1 lekérdezés, a képválasztó megnyitása +1. Utána a gépen megjegyzett kép jelenik meg,
  így a visszatérő ételek miatt havonta jellemzően néhány tucat lekérdezés fogy. Kérések között min. 1,1 mp szünet,
  HTTP 429 esetén a bővítmény a megadott ideig szünetel, és a szabad képtárakban keres.
- A Brave-képek receptoldalak fotói, szerzői jog védi őket: a kártyán a forrásoldal neve és
  **„csak személyes használatra”** jelölés látszik. Ha a választásfájlt megosztod, ezeket a képcímeket is továbbadod.
- A beállítások oldalon a **Törlés** gomb eltávolítja a kulcsot és a Chrome-engedélyt is.

**Hibaüzenetek (1.3.1):**
- *„a kulcsot nem fogadta el (SUBSCRIPTION_TOKEN_INVALID)”*: a Brave a hibás kulcsra **422**-t ad, nem 401-et.
  Másold be újra a kulcsot (a Brave-dashboardon a teljes *API Key* értéket, ne a kulcs nevét), és nézd meg,
  hogy a kulcs olyan előfizetéshez tartozik-e, amelyben a **Search** (képkeresés) szerepel.
- Ha a Brave nem a kulcsot, hanem egy paramétert utasít el (pl. a `country=HU` beállítást), a bővítmény
  automatikusan `country=ALL`-ra vált nyelvszűrő nélkül, és újrapróbálja.
- Beillesztéskor a szóközöket, sortöréseket, idézőjeleket és láthatatlan karaktereket a bővítmény kiszűri.

**Ha nem működik a Brave keresés (új, 1.4):**
- Ha **elfogy a keresési keret** (a Brave 429-et ad, és a havi keret 0), vagy a kulcs hibás, a hálózat nem elérhető,
  a bővítmény ezt jelzi:
  - a panel tetején sárga sáv: *„⚠️ Elfogyott a Brave keresési kerete (újra működik: december 31.). A képek most
    tartalék forrásból jönnek…”*,
  - a tartalékból jövő képeken **„⚠ tartalék kép”** címke, kép nélkül *„⚠ nem ment a keresés”*,
  - a képválasztóban és a beállítások oldalon ugyanez a figyelmeztetés.
- Ilyenkor a képek a szótárból és a szabad képtárakból (Wikimedia Commons, Wikipédia, Openverse) jönnek.
- Ezeket a tartalékképeket a bővítmény **nem jegyzi meg**, így amikor a keret újraindul (a Brave `X-RateLimit-Reset`
  fejléce szerinti időpontban), az ételek újra Brave-képet kapnak, és a jelzés eltűnik.
- A keret elfogyása után a bővítmény a visszaállásig nem küld több kérést a Brave-nek; rossz kulcsnál 10 percig szünetel.
  Új kulcs mentése vagy a „Kulcs kipróbálása” gomb a szünetet azonnal megszünteti.
- A másodperces korlát (1 kérés/mp) miatti 429-nél egyszer, 1,5 mp múlva újrapróbálja.

## Kattintás egy képre (új, 1.1)
Egy ételképre kattintva **nagy nézet** nyílik:
- nagyban látszik a kép a forrással, a szerzővel és a licenccel;
- alatta a **„Nem ez az? Válassz jobbat”** rácsban 10–15 másik találat;
- egy **keresőmező**, ahová magyarul vagy angolul be lehet írni, mit keressen (pl. „brokkolileves”, „chicken stew”);
- a **„✓ Ez legyen a kép!”** gombbal a választás véglegesen elmentődik (zöld ✓ a kártyán). Mivel a menü
  visszatérő ételekből áll, minden ételt elég egyszer kijavítani.

A választások a beállítások oldalon fájlba menthetők és egy másik gépen betölthetők (pl. testvér, osztálytárs).

## Saját kép beillesztése (új, 1.2)
Sok magyar menzaételről (pl. *rakott kelkáposzta*) **egyáltalán nincs** szabad licencű kép a Wikimedia Commonsban
és az Openverse-ben; a Google-találatok receptoldalak (Nosalty, Mindmegette, Street Kitchen…) szerzői jog védte fotói.
Ezért a nagy nézet alján van egy **„Saját kép (szülőknek)”** rész:
- **🔎 Keresés a Google Képekben** – új lapon megnyitja a Google Képeket az étel nevével, **biztonságos kereséssel**
  (`safe=active`). Ez egy sima link: a bővítmény nem olvassa, nem tölti le és nem dolgozza fel a Google oldalát.
- A kiválasztott képen jobb klikk → **„Kép másolása”**, majd a bővítmény ablakában **Ctrl+V** (Macen ⌘+V),
  vagy a kép **ráhúzható** a szaggatott keretre. Képcím (https-URL) beillesztése is működik.
- A beillesztett képet a bővítmény **helyben kicsinyíti** (max. 640 px, JPEG), és a „✓ Ez legyen a kép!” gombbal
  a gépen menti el. Kifelé semmi nem megy. Az ilyen kép „saját választás, csak személyes használatra” jelölést kap.

Egyéb javítások 1.2-ben:
- „Rakott …” ételek egytálételként (casserole) keresve – korábban a „Rakott kelkáposzta” a nyers kelkáposzta
  (földön, kertben) képét kapta.
- Nyers alapanyag-, növény-, kert-, táj-, épület- és csillagászati képek kiszűrése (a választóban korábban
  csillagfotók is megjelentek).
- A választóban csak a valószínűleg ételt ábrázoló képek jelennek meg (pontszám ≥ 0).

## Okos képkeresés (új, 1.1)
A korábbi verzió gyakran általános képet adott, ha nem talált pontos egyezést (a „leves” egy spárgakrémleves,
a „tészta” egy tésztagép, a „csirke” egy egész sült csirke képe volt). Most:

1. **Szóelemzés:** a magyar összetett ételnevet szóelemekre bontja, és angol keresőkifejezést épít belőle:
   „brokkoli·krém·leves” → *broccoli cream soup*, „csibe·ragu·leves” → *chicken soup*,
   „csirke·tokány” → *chicken stew*. A „…val/vel” kísérők („bulgurral”, „brokkolirózsával”) csak másodlagosak.
   Ismert menzaételekhez kész kifejezés van („csurgatott tésztaleves” → *egg drop soup* / *Einlaufsuppe*).
2. **Több forrás, egyre általánosabb kifejezésekkel:** előbb a magyar név („lencsefőzelék”), majd a pontos angol,
   végül az általánosabb („chicken stew” → „stew”).
3. **Minden találat pontozása:** a kép címének és Commons-kategóriáinak egyeznie kell az étel **típusával**
   (leves, pörkölt, tészta…) **és** legalább egy összetevőjével. Levonás jár az ételben nem szereplő összetevőért
   (spárga a brokkolilevesnél), a nyers alapanyagért, a tésztagépért, a könyvért, a növényért és az infografikáért.
   **Gyerekvédelmi szűrő** szűri ki az alkoholt és a vágóhídi képeket.
4. Ha nincs biztos találat, az étel **típusának** általános képe jelenik meg **„hasonló kép”** címkével,
   és a bővítmény 3 nap múlva újrapróbálja.

## Képkeresés sorrendje
1. **Helyi gyorsítótár** (`chrome.storage.local`) – a kézzel választott kép mindig elsőbbséget kap.
2. **Beépített szótár** – gyakori menzaételek ellenőrzött Commons-képei. Csak akkor használja,
   ha a szótári szó az étel nagy részét lefedi (a „kakaó” bejegyzés nem kerül a „kakaós csigához”).
   - **2b. Brave Search** – csak ha meg van adva a kulcs (lásd fent). Ha talál, a többi forrás nem fut.
3. **Openverse API** – kulcs nélkül, max. 1 kérés/mp, `mature=false`, csak az első kifejezésre
   (a névtelen kvóta kb. 10 keresés/nap/IP).
4. **Wikimedia Commons fájlkeresés** + **magyar Wikipédia** – kulcs nélkül, kérések között min. 0,7 mp szünet;
   HTTP 429 esetén a bővítmény a megadott ideig szünetel.
5. **Pexels** – csak saját kulccsal (ilyenkor engedélyt kér az `api.pexels.com`-ra).
6. **„Hasonló kép”** az étel típusa szerint, végül étel-emoji (🍲, 🍝 …).

**Fordítás:** ha a Chrome beépített Translator API-ja elérhető (eszközön futó modell), az ételnevet angolra fordítja
az Openverse/Pexels kereséshez. Ha a nyelvi modell még nincs letöltve, az első kattintáskor indul a letöltés.
Ha nem érhető el, a bővítmény fordítás nélkül működik.

## Adatvédelem (kiskorú felhasználók)
- Nincs saját szerver, nincs analitika, nincs reklám, nincs személyes fiók. (2.1: belépve egy kikapcsolható, névtelen gépszámláló – lásd fent.)
- Az oldalról **csak a menü-tooltip szövegét** olvassa; nevet, felhasználói adatot, űrlapot nem.
- Kifelé csak az **étel neve** megy (Openverse / Wikipédia / opcionálisan Brave Search és Pexels). Cookie nem megy (`credentials: 'omit'`).
- A képek `referrerpolicy="no-referrer"`-rel töltődnek, így az iskola oldalának címe sem jut el a képszolgáltatóhoz.
- Közös képtár (2.0, csak belépés után): a kiválasztott képek linkje + ételnév + forrás a Firebase EU-s tárhelyére kerül, amit csak az osztályjelszóval lehet olvasni.
- Engedélyek: `storage`, host: `api.openverse.org`, `commons.wikimedia.org`, `hu.wikipedia.org`, `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com` (a közös képtárhoz); opcionális: `api.search.brave.com`, `api.pexels.com` (csak kulcs megadásakor kéri).
  A content script csak a `https://*.e-menza.hu/*` oldalakon fut.
- Nincs Google Képkereső vagy egyéb scraping. A „Keresés a Google Képekben” gomb csak egy link, amelyet a
  felhasználó maga nyit meg; ilyenkor az étel neve a Google-hoz kerül, mint bármely saját keresésnél.

## Ismert korlátok
- **Openverse kulcs nélkül napi ~10 keresést enged IP-címenként.** Ha elfogy (HTTP 429), a bővítmény
  a megadott ideig kihagyja az Openverse-t, és a Wikipédia keres helyette. Mivel a menü visszatérő ételekből áll,
  a gyorsítótár miatt ez a gyakorlatban kevés kérést jelent.
- A valódi e-menza oldal DOM-ját bejelentkezés nélkül nem láttam; a felismerés két módot kezel
  (GWT-popup tooltip és natív `title` attribútum), és a képernyőképek alapján épített mock oldalon tesztelve működik.
- A logó (`assets/logo.svg`, `assets/logo.png`, `icons/`) saját rajz: ívekből szerkesztett orchidea, a repó AGPL-3.0 licence alá tartozik.
  Nem az iskola hivatalos jele.

## Fejlesztés / teszt
- `node test/parse.test.js` – a tooltip-szöveg feldolgozásának tesztjei (a 3 valódi képernyőkép szövegével).
- `node test/query.test.js` – a szóelemző és a találat-pontozó tesztjei (a képernyőképek ételeivel).
- `node test/i18n.test.js` – a magyar és az angol szövegkészlet teljes-e, és minden használt kulcs létezik-e.
- `node test/cloud.test.js` – osztálykód, dokumentumazonosító, megosztható kép (link vagy kicsinyített másolat).
- `cd firebase && npx firebase emulators:exec --project demo-menza --only auth,firestore "node ../test/cloud.emulator.js"` –
  a közös képtár és a Firestore-szabályok teljes tesztje a Firebase emulátoron (két szülő + admin, zárolás, idegen fiók, nem-kép és túl nagy data:-kép tiltása). Java 25+ kell.
- `src/dictionary.js` generált fájl (Wikipédia-szócikkek fő képei + Commons metaadat).

## English

**Menza Pictures** shows the e-menza school lunch menu with pictures. When a student hovers over a day's **“A”** or **“B”**
choice on the e-menza ordering page (`https://*.e-menza.hu`), a friendly panel appears under the menu tooltip with a
square grid of dish pictures, the source, author and licence of each picture, and a big A/B badge.

- **Shared class library (2.0):** sign in with the shared class password in the settings; a picture one parent picks shows up for every parent (“☁️ shared choice”, source “shared library (cloud)”). Previous picture can be restored; the admin can lock or remove. Only dish name + picture link + source/licence are stored (Google Firebase, EU region). Setup: `firebase/SETUP.md`.
- **Device count (2.1):** while signed in, at most once a day a random device ID, the extension version and the day of last use are stored (no name, email or IP). Only the admin sees totals (settings → “How many devices?”). Can be turned off; turning it off deletes the entry. Re-publish `firebase/firestore.rules`.
- **Language:** open the extension's settings (click its icon) → **Language / Nyelv** → *Automatic*, *Magyar* or *English*.
  Dish names come from the e-menza site in Hungarian; in English mode each one shows its English name underneath.
- **Install (developer mode):** unzip → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** →
  select the folder that contains `manifest.json`.
- **Image search order:** local cache → built-in dictionary → Brave Search (optional, your own key) →
  Openverse / Wikimedia Commons / Wikipedia → Pexels (optional) → general picture by dish type.
- **Click a picture** to enlarge it, pick a better one, search with your own words, or paste your own picture (Ctrl+V).
- **Privacy:** no own server, no analytics. Only the dish name (or its English search phrase) is sent to the image
  services, without cookies or referrer. API keys stay on your computer.

