# Közös képtár – Firebase beállítása (egyszer, kb. 15 perc, a szervező/admin csinálja)

A bővítmény 2.0-tól közös, jelszóval védett képtárat használ: amit egy szülő kiválaszt, az az osztály minden
szülőjénél megjelenik („☁️ közös választás”). A tárhely a Google Firebase ingyenes (Spark) csomagja, EU-régióban.
Saját szervert nem üzemeltetünk. A tárhelybe csak ételnév + kép-link + forrás/licenc kerül.

## 1. Projekt létrehozása
1. Nyisd meg: <https://console.firebase.google.com> → **Create a project** (Projekt létrehozása).
2. Név: pl. `menza-kepek`. A Google Analytics-et **kapcsold ki** (nem kell, és így nincs statisztika).
3. A csomag maradjon **Spark (ingyenes)**. Bankkártya nem kell.

## 2. Belépés (Authentication)
1. Bal menü: **Security → Authentication → Get started**. (Régebbi konzolban: Build → Authentication. Ha nem találod,
   írd be a bal felső **Search for products** mezőbe: `Authentication`.)
2. **Sign-in method** fül → **Email/Password** → *Enable* → Save. (A „passwordless” maradjon kikapcsolva.)
3. **Users** fül → **Add user**, két fiók:
   - `menza-szulo@tsw-ai.hu` – jelszó: a **közös osztályjelszó** (ezt kapják meg a szülők);
   - `menza-admin@tsw-ai.hu` – jelszó: a **saját admin jelszavad** (ezt ne add tovább).
   Pontosan ezeket a címeket írd be: a bővítmény és a szabályok ezeket várják. A Firebase nem küld rájuk levelet,
   és belépéshez nem kell, hogy létező postafiók legyen. Ha a tsw-ai.hu alatt álnévként (alias) létrehozod őket a
   saját fiókodra, akkor a Firebase „elfelejtett jelszó” levele is hozzád érkezik.
4. **Settings** fül → **User actions** → vedd ki a pipát az **Enable create (sign-up)** elől → Save.
   Így idegen nem tud magának fiókot nyitni (a szabályok amúgy is csak a két fióknak engednek bármit).

## 3. Adatbázis (Firestore)
1. Bal menü: **Databases & Storage → Firestore → Create database**. (Régebbi konzolban: Build → Firestore Database.
   Keresővel: `Firestore`.)
2. Edition: **Standard**. Location: **eur3 (Europe)** vagy **europe-west3 (Frankfurt)**. Ez később nem módosítható.
3. Mód: **Production mode** (minden tiltva, amíg a szabályokat be nem másolod).
4. **Rules** fül → töröld a mostani szöveget → másold be a repó [`firebase/firestore.rules`](firestore.rules) fájljának
   teljes tartalmát → **Publish**.

## 4. Webes beállítás kimásolása
1. A **Project Overview** oldalon **+ Add app** → a **`</>`** (Web) ikon. (Vagy: Settings → Project settings → General →
   lent **Your apps** → `</>`.)
2. App neve: `menza-kepek`. Firebase Hosting **nem** kell → **Register app**.
3. Megjelenik egy `const firebaseConfig = { apiKey: "…", projectId: "…", … }` részlet. **Másold ki az egészet.**
   (Ez nem titok – a hozzáférést a jelszó és a szabályok védik –, de felesleges nyilvánosan közzétenni.)

## 5. A bővítményben
1. Bővítmény ikon → beállítások → **☁️ Közös képtár**.
2. Az **Osztálykód** mezőbe illeszd be a kimásolt `firebaseConfig` részletet → **Mentés**.
3. Pipáld be: **Admin vagyok**, írd be az admin jelszót → **Belépés**.
4. **Saját választásaim feltöltése a közös tárhelyre** – a gépeden lévő kiválasztott képek (pl. a 84) felkerülnek.
   A link nélkül beillesztett képek (2.2-től) kicsinyített másolatként kerülnek fel. Ha egy képet nem sikerül
   elég kicsire tömöríteni, a gomb név szerint kiírja: ennél kattints a képre és válassz újat.
5. **Osztálykód másolása** – ezt küldd el a szülőknek (pl. az osztály csoportjába), **a jelszót külön üzenetben**.

## A szülők teendője
Bővítmény telepítése → beállítások → **Osztálykód** beillesztése → **Mentés** → **közös osztályjelszó** → **Belépés**.

## Jelszócsere, kitiltás
- Ha a Firebase-konzolban (Authentication → Users → `szulo@…` → Reset password / jelszó módosítása) megváltoztatod
  az osztályjelszót, mindenki kilép, és a panel jelzi, hogy újra be kell lépni.
- Rossz kép: kattints rá → **↩ Előző kép visszaállítása**. Admin: **🔒 Zárolás** (a szülők nem írhatják át) és **🗑 Törlés**.

## Hány gépen fut? (2.1)
- Adminként belépve a beállítások → **☁️ Közös képtár** → **Hány gépen fut?** gomb: „Gépek összesen · aktív az elmúlt
  7 / 30 napban · verziók”.
- Minden gép belépve naponta legfeljebb egyszer felír a `devices` gyűjteménybe egy **véletlen gép-azonosítót**, a
  bővítmény verzióját és az utolsó használat **napját** (időpont, név, e-mail, IP nélkül). A szabályok más mezőt nem
  engednek, és a szülők nem listázhatják; csak az admin látja.
- Szülőként kikapcsolható („Névtelen gépszámlálás” pipa) – ilyenkor a gép bejegyzése törlődik.
- **Ha a 2.0-s szabályokat már beállítottad:** másold be újra a `firestore.rules` teljes tartalmát → **Publish**,
  különben a számláló nem tud írni (a képtár ettől függetlenül működik).
- **Chrome Web Store-statisztika:** a nem nyilvános listázás után a Web Store fejlesztői felületén (Analytics) is
  látszik a telepítések és a heti aktív felhasználók száma – ez csak a Web Store-ból telepített példányokat számolja.

## Ingyenes keret
Firestore Spark: napi 50 000 olvasás, 20 000 írás. A bővítmény percenként legfeljebb egyszer, és csak a változásokat
kéri le, így egy osztálynyi szülő ennek töredékét használja. Ha mégis elfogyna, a panel jelzi, és másnap újra működik.
