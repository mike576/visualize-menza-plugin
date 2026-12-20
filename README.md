# Menza Képek – Orchidea (Chrome-bővítmény, Manifest V3)

Az e-menza rendelőoldalán (`https://*.e-menza.hu`) amikor a diák egy nap **„A”** vagy **„B”** gombja fölé viszi az egeret,
a menü-tooltip **alatt** megjelenik egy barátságos panel:

- fejlécben az **Orchidea logó**, a nap (pl. `01-04 H`) és egy nagy, színes **A** (kék) / **B** (narancs) jelvény,
  amelyből látszik, melyik menü fölött áll az egér;
- alatta az ételek **négyzetes képrácsban**, a nevükkel;
- minden kép alatt **„ℹ️ forrás”** link, a **szerző** és a **licenc**; a 🚫 gombbal rossz kép helyett újat lehet kérni.

## Telepítés (fejlesztői mód)
1. Csomagold ki a `menza-kepek.zip`-et egy mappába.
2. Chrome → `chrome://extensions` → jobb felül **Fejlesztői mód** be.
3. **Kicsomagolt bővítmény betöltése** → válaszd ki a mappát (amiben a `manifest.json` van).
4. Nyisd meg az e-menza oldalt, a rendelésnél vidd az egeret egy „A”/„B” gomb fölé.

A bővítmény ikonjára kattintva nyílnak a beállítások (online keresés ki/be, opcionális Pexels-kulcs, gyorsítótár törlése).

## Képkeresés sorrendje
1. **Helyi gyorsítótár** (`chrome.storage.local`) – egyszer megtalált kép újra felhasználva.
2. **Beépített szótár** – 62 gyakori menzaétel + 19 kulcsszó, Wikipédia-szócikkek fő képeivel
   (Wikimedia Commons, csak CC0 / Public domain / CC BY / CC BY-SA). A leghosszabb egyező név nyer
   („paradicsomleves betűtésztával” → paradicsomleves).
3. **Openverse API** – kulcs nélkül, sorba állítva, max. 1 kérés/mp, `mature=false`.
4. **Magyar Wikipédia** – a találat szócikk fő képe, Commons licenc- és szerzőadatokkal.
5. **Pexels** – csak ha a beállításokban saját kulcsot adsz meg (ekkor kér engedélyt az `api.pexels.com`-ra).
6. **Kulcsszavas tartalék** – pl. „…leves” → leves-kép, „…tészta” → tészta-kép. Ezt szándékosan a végére tettem,
   hogy a „Csiberagú leves” előbb konkrét képet kapjon, és csak akkor általános levest, ha nincs jobb.
   Ha semmi nincs, egy étel-emoji (🍲, 🍝 …) jelenik meg.

**Fordítás:** ha a Chrome beépített Translator API-ja elérhető (eszközön futó modell), az ételnevet angolra fordítja
az Openverse/Pexels kereséshez. Ha a nyelvi modell még nincs letöltve, az első kattintáskor indul a letöltés.
Ha nem érhető el, a bővítmény fordítás nélkül működik.

## Adatvédelem (kiskorú felhasználók)
- Nincs saját szerver, nincs analitika, nincs reklám, nincs fiók.
- Az oldalról **csak a menü-tooltip szövegét** olvassa; nevet, felhasználói adatot, űrlapot nem.
- Kifelé csak az **étel neve** megy (Openverse / Wikipédia / opcionálisan Pexels). Cookie nem megy (`credentials: 'omit'`).
- A képek `referrerpolicy="no-referrer"`-rel töltődnek, így az iskola oldalának címe sem jut el a képszolgáltatóhoz.
- Engedélyek: `storage`, host: `api.openverse.org`, `hu.wikipedia.org`; opcionális: `api.pexels.com`.
  A content script csak a `https://*.e-menza.hu/*` oldalakon fut.
- Nincs Google Képkereső vagy egyéb scraping.

## Ismert korlátok
- **Openverse kulcs nélkül napi ~10 keresést enged IP-címenként.** Ha elfogy (HTTP 429), a bővítmény
  a megadott ideig kihagyja az Openverse-t, és a Wikipédia keres helyette. Mivel a menü visszatérő ételekből áll,
  a gyorsítótár miatt ez a gyakorlatban kevés kérést jelent.
- A valódi e-menza oldal DOM-ját bejelentkezés nélkül nem láttam; a felismerés két módot kezel
  (GWT-popup tooltip és natív `title` attribútum), és a képernyőképek alapján épített mock oldalon tesztelve működik.
- A logó egy saját rajzolású orchidea (`assets/logo.svg`). Ha van hivatalos iskolai logó, csak cseréld ki ezt a fájlt.

## Fejlesztés / teszt
- `node test/parse.test.js` – a tooltip-szöveg feldolgozásának tesztjei (a 3 valódi képernyőkép szövegével).
- `src/dictionary.js` generált fájl (Wikipédia-szócikkek fő képei + Commons metaadat).
