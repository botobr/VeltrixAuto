# Tesztelési dokumentáció

## 1. A feladat leírása

A tesztelés célja a Veltrix alkalmazás (használtautó-kereskedés és tuning alkatrész webshop) működésének ellenőrzése, három szinten:

- **unit tesztek:** egy-egy függvény önmagában – a backendben (pl. az autó adatainak ellenőrzése, a dashboard számításai, a számla adatai) és a frontendben (formázás, szűrők, hitelszámítás, API-hívás, hookok);
- **integrációs tesztek:** a valódi backend API, valódi (memóriában futó) MongoDB adatbázissal;
- **E2E (végponttól végpontig) tesztek:** a teljes weboldal böngészőben, Cypress-szel;
- **akadálymentességi tesztek:** az oldalak automatikus ellenőrzése az axe-core-ral (WCAG 2.1 A és AA);
- **a tesztek mérése:** kódlefedettség (9. fejezet), mutációs tesztelés a tesztek minőségére (10. fejezet), és terheléses teszt a szerver teljesítményére (11. fejezet).

A dokumentum 2–7. fejezete a backend alap HTTP-végpontjait vizsgáló `backend/tests/server.test.js` fájlt mutatja be részletesen (benne a szándékosan sikertelen tesztekkel). A 8. fejezet a teljes tesztcsomagot sorolja fel.

## 2. A tesztelés célja

A `server.test.js` tesztjei azt ellenőrzik, hogy:

- az egészségügyi ellenőrző végpont sikeres választ ad-e;
- az API válaszaiban benne vannak-e a biztonsági fejlécek;
- a hiányos bejelentkezési adatok megfelelő hibakódot eredményeznek-e;
- a dashboard bejelentkezés nélkül nem érhető-e el;
- a felhasználók lekérdezése adminisztrátori jogosultság nélkül megtagadásra kerül-e.

A fájl 4 sikeres és 2 szándékosan sikertelen tesztesetet tartalmaz. A sikertelen esetek azt mutatják be, hogy a teszt képes felismerni a várt és a tényleges eredmény közötti eltérést.

## 3. Tesztelési környezet

| Tulajdonság | Érték |
| --- | --- |
| Programozási nyelv | JavaScript (Node.js 22+) |
| Tesztelés típusa | unit, integrációs (HTTP-végpont) és E2E teszt |
| Tesztelt alkalmazás | Veltrix backend és frontend |
| Tesztelési keretrendszer (backend) | Node.js beépített `node:test` modulja |
| Ellenőrzés | Node.js beépített `assert/strict` modulja |
| Adatbázis a tesztekhez | `mongodb-memory-server` (memóriában futó MongoDB, minden teszt előtt kiürítve) |
| Frontend unit tesztek | Vitest 5 + Testing Library, jsdom (böngésző helyett) |
| E2E eszköz | Cypress 16 (külön tesztszerverrel: `backend/tests/e2e/szerver.js`) |
| Akadálymentesség | axe-core 4 (saját `cy.akadalymentesseg()` Cypress parancs) |
| Kódlefedettség | Node.js beépített lefedettségmérése (backend), `@vitest/coverage-v8` (frontend) |
| Mutációs tesztelés | Stryker 10 (`@stryker-mutator/vitest-runner`) |
| Terheléses teszt | autocannon 8 |
| Tesztparancsok | `npm test` (backend), `npm test` és `npm run e2e` (frontend), lásd a 8.1 pontot |

A tesztek nem használják az éles adatbázist és a külső szolgáltatásokat: a Cloudinary (képfeltöltés), a Stripe (fizetés), a Billingo (számlázás) és az e-mail küldés helyett a tesztek kamu függvényeket használnak, amelyek megjegyzik, hogy mit kellett volna csinálniuk.

## 4. Tesztesetek meghatározása (`server.test.js`)

| Teszt ID | Teszt megnevezése | Kérés | Elvárt eredmény | Teszt típusa |
| --- | --- | --- | --- | --- |
| T01 | Health végpont ellenőrzése | `GET /api/health` | HTTP `200` | Sikeres |
| T02 | Biztonsági fejlécek | `GET /api/health` | `X-Frame-Options: DENY`, szigorú CSP, `nosniff`, nincs `X-Powered-By` | Sikeres |
| T03 | Bejelentkezés hiányzó adatokkal | `POST /api/auth/bejelentkezes`, üres JSON törzs | HTTP `400` | Sikeres |
| T04 | Dashboard bejelentkezés nélkül | `GET /api/admin/dashboard` | HTTP `403` | Sikeres |
| T05 | Bejelentkezés hibás elvárással | `POST /api/auth/bejelentkezes`, üres JSON törzs | A teszt `200`-at vár, a tényleges eredmény `400` | Sikertelen |
| T06 | Felhasználók lekérése jogosultság nélkül | `GET /api/felhasznalok` | A teszt `200`-at vár, a tényleges eredmény `403` | Sikertelen |

## 5. Tesztelési megvalósítás

A teszt előtt a backend egy véletlen porton elindul (adatbázis nélkül, memóriában tárolt munkamenettel), a tesztek pedig `fetch()` segítségével küldenek HTTP-kéréseket.

Sikeres tesztek (részlet):

```javascript
test('GET health: pass', async () => {
    const valasz = await fetch(url + '/api/health');
    assert.equal(valasz.status, 200);
});

test('POST login hiányzó adatokkal: pass', async () => {
    const valasz = await login();
    assert.equal(valasz.status, 400);
});
```

![A tesztek futtatásának eredménye](image.png)

A szándékosan sikertelen tesztek:

```javascript
// Ez a két teszt szándékosan rossz, a tesztelési dokumentációban a sikertelen teszt példája.
test('POST login: fail demo', async () => {
    const valasz = await login();
    assert.equal(valasz.status, 200); // valójában 400 jön
});

test('GET felhasználók admin nélkül: fail demo', async () => {
    const valasz = await fetch(url + '/api/felhasznalok');
    assert.equal(valasz.status, 200); // valójában 403 jön
});
```

## 6. Teszteredmények (`server.test.js`)

| Teszt ID | Elvárt eredmény | Tényleges eredmény | Állapot |
| --- | --- | --- | --- |
| T01 | `200` | `200` | Sikeres |
| T02 | biztonsági fejlécek | megvannak | Sikeres |
| T03 | `400` | `400` | Sikeres |
| T04 | `403` | `403` | Sikeres |
| T05 | `200` | `400` | Sikertelen, az eltérés szándékos |
| T06 | `200` | `403` | Sikertelen, az eltérés szándékos |

## 7. Összegzés (`server.test.js`)

A tesztelés igazolta, hogy az alkalmazás egészségügyi végpontja megfelelően működik, a válaszokban benne vannak a biztonsági fejlécek, a hiányos bejelentkezési kérésre `400`-as, a jogosultság nélküli kérésekre `403`-as hibakódot ad.

A két sikertelen teszt bemutató célú. Ezek nem backend-hibát jeleznek: a tesztekben szándékosan helytelen, `200`-as elvárás szerepel, miközben az alkalmazás helyesen `400`-as, illetve `403`-as választ küld.

## 8. A teljes tesztcsomag

### 8.1 Futtatás

| Parancs | Hol | Mit futtat |
| --- | --- | --- |
| `npm test` | `backend` | az összes unit és integrációs teszt |
| `npm run test:egyseg` | `backend` | csak a unit tesztek |
| `npm run test:integracio` | `backend` | csak az integrációs tesztek |
| `npm test` | `frontend` | a frontend unit tesztek (Vitest) |
| `npm run e2e` | `frontend` | a Cypress E2E és akadálymentességi tesztek (elindítja a tesztszervert és a frontendet is) |
| `npm run e2e:open` | `frontend` | a Cypress ablaka, a tesztek egyenként futtathatók |
| `npm run test:lefedettseg` | `backend`, `frontend` | kódlefedettség (9. fejezet) |
| `npm run test:mutacios` | `frontend` | mutációs tesztelés, kb. 15 perc (10. fejezet) |
| `npm run test:terheles` | `backend` | terheléses teszt, kb. 1,5 perc (11. fejezet) |

### 8.2 Unit tesztek (`backend/tests/*.test.js`)

**`autoAdatok.test.js`** – az autó űrlap ellenőrzése, szűrés, slug

- érvényes autóadatok: nincs hiba, alapértékek beállnak
- hiányzó kötelező mező és kép nélküli autó: hiba
- ismeretlen váltó, hibás alvázszám és tört évjárat: hiba
- idegen domainről származó kép nem fogadható el
- felszereltség: ismétlődések és üres elemek kiszűrve
- állapotmódosítás: csak az engedélyezett mezők, érvényes státusz
- slug: ékezetek eltávolítva, azonosító visszanyerhető
- szűrő: tartományok, többes érték és nyilvános feltételek
- szűrő: reguláris kifejezés karakterei nem törik el a keresést
- mentett keresés: ismeretlen kulcsok eldobva
- nyilvános válasz: belső adatok rejtve, régi egyképes rekord képtömbbé alakul

**`dashboard.test.js`** – a dashboard számításai

- időszak: ismert kulcs, ismeretlen esetén 30 nap, „osszes” határ nélkül
- budapesti nap: UTC éjfél előtt már a következő nap
- napi és havi kulcsok: a mai nappal / folyó hónappal zárnak, évhatáron is
- idősor: a hiányzó kulcsok 0 értéket kapnak, az ismeretlenek kimaradnak
- változás: százalék egy tizedesre, 0 vagy hiányzó előzménynél null
- kategóriák: csökkenő sorrend, a sok kategória vége „Egyéb”
- ársávok: minden sáv szerepel, az üresek 0-val
- eladás: elkelt autónál a dátum és az ár (vételár) automatikusan kitöltődik
- eladás: megadott eladási ár megmarad, visszaállításkor törlődik
- eladási adatok validálása: jövőbeli dátum és negatív ár hiba

**`szamlazas.test.js`** – a Billingónak küldött számla adatai (új)

- számla adatai: bruttó árak 27% ÁFA-val, szállítás és kezelési díj külön sorban (a tételek összege egyezik a végösszeggel)
- ingyenes szállításnál nincs szállítási sor; kártyánál online bankkártya a fizetési mód
- partner: magánszemély adószám nélkül, cég adószámmal
- kupon: a kedvezmény negatív tételként szerepel, a számla végösszege egyezik a fizetettel

**`ertekelesek.test.js`** – értékelések és készlet-értesítés segédfüggvényei (új)

- név rövidítése: vezetéknév + a keresztnév kezdőbetűje
- értékelés ellenőrzése: csillag egész 1 és 5 között, szöveg 10–1000 karakter
- készlet-értesítés: az e-mail cím kisbetűs és szóköz nélküli, a rosszat elutasítja

**`server.test.js`** – lásd a 2–7. fejezetet.

### 8.3 Integrációs tesztek (`backend/tests/integracio/*.test.js`)

Minden teszt előtt üres adatbázis indul. A tesztek bejelentkezett klienseket használnak (vendég, vásárló, értékesítő, admin), és HTTP-kérésekkel ellenőrzik az API-t.

**`autok.test.js`** – hirdetések

- értékesítő hirdetést hoz létre; a belső statisztikát látja, a pénzügyi adatot nem
- elkelt státusz: az eladási dátum és ár automatikusan kitöltődik, visszaállításkor törlődik
- értékesítő szerkesztése nem írja felül az admin által rögzített eladási árat
- értékesítő új eladott autónál nem adhat meg eladási árat (a vételár lesz)
- nyilvános nézet: rejtett és eladott autó kimarad, belső adatok nem kerülnek ki
- szűrés és rendezés a nyilvános listában
- törlés: értékesítőnek tiltott; adminnál a képek és a kedvencek is takarítva
- megtekintés számlálása: látogatónál nő, munkatársnál nem

**`jogosultsagok.test.js`** – szerepkörök és fiókbiztonság

- jogosultsági mátrix: 34 védett végpont × 4 szerepkör (vendég, vásárló, értékesítő, admin)
- /auth/profil: a jogok listája a szerepkörhöz igazodik
- admin értékesítőt hoz létre; ismeretlen szerepkör elutasítva
- lefokozás azonnal érvényes, a munkamenet nem őrzi meg a régi jogot
- a nyilvános regisztráció nem adhat munkatársi szerepkört
- az új regisztráció e-mail-megerősítésig nem léptethető be
- a jelszó-visszaállítás nem árulja el, létezik-e az e-mail-cím
- érvénytelen vagy lejárt tokennel nem módosítható e-mail vagy jelszó

**`dashboard.test.js`** – a dashboard ismert adatokkal, kézzel kiszámolt elvárt értékekkel

- bevétel: időszak, előző időszak, változás, átlagok (30 nap)
- készlet: darab, érték, állásidő, státuszok, kategóriák, ársávok
- márkák és telephelyek: készlet és időszaki bevétel összefésülve
- teljes időszak: nincs előző időszak; ismeretlen időszak → 30 nap
- érdeklődések: státuszok, időszak, napi idősor
- értékesítő: a dashboard pénzügyi adatok nélkül érkezik
- üres adatbázis: minden nulla, nincs hiba

**`erdeklodesek.test.js`** – érdeklődés az autókról

- érdeklődés: beérkezik, az értékesítő kezeli, de nem törölheti
- spamszűrés: kitöltött rejtett mező vagy túl gyors kitöltés → látszólag siker, de nem mentjük
- rejtett autóra nem lehet érdeklődni

**`webshop-termekek.test.js`** – alkatrészek

- termék létrehozása: validáció, ismétlődő cikkszám, kompatibilitás kötelező
- „Melyik autódhoz?” szűrés: márka, modell, évjárat; az univerzális mindig illik
- platformra megadott alkatrész a részletesebb modellnevű autóra is illik (szavas előtag)
- ár szerinti rendezés és szűrés az akciós árral számol
- autó adatlapja: előbb a típusra illők, aztán az univerzálisak
- szűrőadatok, adatlap, gyors módosítás és törlés jogosultsággal
- képvédelem: autó képe nem rendelhető termékhez, és a takarítás nem törli a termék képét

**`webshop-rendelesek.test.js`** – kosár és rendelés

- kosár: a szerver számol (akciós ár, ingyenes szállítási határ, utánvét díja), hibák jelezve
- rendelés utánvéttel: készlet csökken, végösszeg a szerverről, visszaigazolás csak kulccsal
- hiányzó készlet: 409, és a már lefoglalt tételek visszakerülnek
- párhuzamos rendelés az utolsó darabra: pontosan egy sikerül
- lemondás: a készlet egyszer kerül vissza; lemondott rendelés nem állítható vissza
- előre utalás: fizetés rögzítéséig nem dolgozható fel; a státuszok a szállítási módhoz igazodnak
- rendelés validáció: hiányzó adatok, ÁSZF, fizetési mód a szállításhoz

**`webshop-fizetes.test.js`** – kártyás fizetés (Stripe webhook, aláírással)

- kártyás fizetés: átirányítás, aláírt visszajelzés → fizetve; hamis aláírás elutasítva
- lejárt fizetés: a rendelés lemondva, a készlet felszabadul – de csak az aktuális munkamenetre
- ha az online fizetés nem indul el: 502, a rendelés lemondva, a készlet visszakerül
- dashboard webshop-blokk: rendelések és bevétel; értékesítőnél forintösszeg nélkül

**`webshop-takaritas.test.js`** – automatikus lemondás és visszatérítés (új)

- átutalás: 8 nap után automatikusan lemondva, a készlet visszakerül; a friss rendelés marad (és másodszorra nem duplázódik a készlet)
- kártya: elveszett „lejárt” visszajelzés után a takarítás lemondja a rendelést (de 45 percen belül még vár)
- kártya: ha a Stripe szerint kifizették (csak a webhook veszett el), a fizetést rögzítjük
- kártya: ha a Stripe nem elérhető, nem mondjuk le (legközelebb újra próbáljuk)
- admin lemondja a kifizetett kártyás rendelést: a Stripe visszatéríti az összeget
- ha a visszatérítés nem sikerül, a rendelés nem lesz lemondva, és a készlet sem változik
- nem kifizetett vagy utánvétes rendelés lemondásakor nincs visszatérítés

**`webshop-szamlazas.test.js`** – számlázás (új)

- átutalás: a fizetés rögzítésekor elkészül a számla, a vevő csak a számát látja
- utánvét: a számla a teljesítéskor készül el, egyszer
- ha a számla nem készül el, a hiba elmentődik, és az adminban újra lehet próbálni
- kifizetett, számlázott rendelés lemondásakor a számlát sztornózzuk
- számla nélküli (ki nem fizetett) rendeléshez nem kérhető számla

**`webshop-szamla-letoltes.test.js`** – számla letöltése PDF-ben (új)

- a vevő a rendelés kulcsával letöltheti a számlát PDF-ben
- kulcs nélkül, rossz kulccsal vagy számla nélkül nem tölthető le
- admin és értékesítő letöltheti, a sztornó számlát is
- ha a Billingo még készíti a PDF-et: 503 és érthető üzenet

**`webshop-kuponok.test.js`** – kuponkódok (új)

- admin kupont hoz létre; hibás adatot és ismétlődő kódot elutasít
- kosár: százalékos kupon a termékek árából; a kód kisbetűvel is jó
- kosár: fix összegű kupon nem lehet több a termékek áránál
- kosár: érvénytelen kuponoknál (nem létezik, inaktív, még nem / már nem érvényes, elfogyott, túl kicsi rendelés) hibaüzenet, és nincs kedvezmény
- rendelés kuponnal: a kedvezmény bekerül a rendelésbe, a kupon felhasználása nő
- rendelés érvénytelen kuponnal nem megy át (a vevő ne fizessen többet a vártnál)
- egyszer használható kupon: a második rendelés elutasítva, a készlet nem fogy
- párhuzamos rendelés az utolsó kuponra: pontosan egy sikerül
- lemondáskor a kupon felhasználása (egyszer) visszakerül

**`csomagkovetes.test.js`** – csomagkövetés (új)

- feladáskor megadott csomagszám: benne van a vevő levelében és a rendelés oldalán (a szóközök kimaradnak)
- feladás után megadott csomagszámról külön levél megy, ugyanarról másodszor nem; törölhető
- feladás előtt megadott csomagszámról még nem megy levél
- hibás adatok: ismeretlen futár, rossz csomagszám, `javascript:` vagy `http://` link; személyes átvételnél 400, lemondott rendelésnél 409

**`fiok.test.js`** – kedvencek és mentett keresések (új, a kódlefedettség mérése után)

- bejelentkezés nélkül a fiók végpontjai 401-et adnak
- kedvencek: kétszer hozzáadva is csak egyszer, a legújabb elöl, a rejtett hirdetés kimarad, törlés; nem létező autó 404
- mentett keresés: név és legalább egy szűrő kell, a rendezést és az ismeretlen paramétert nem mentjük
- találatok száma, új találatok a megnézésig, átnevezés, értesítés kikapcsolása, törlés
- legfeljebb 20 keresés menthető
- új autónál e-mail megy annak, akinek illő mentett keresése van és nem kapcsolta ki

**`keszlet-ertesites.test.js`** – „Értesíts, ha újra kapható” (új)

- feliratkozás elfogyott termékre; ugyanaz a cím kétszer is csak egyszer kerül be
- hibás kérések: rossz e-mail, kapható, rejtett vagy nem létező termék
- készlet feltöltésekor mindenki egy levelet kap, utána a feliratkozás törlődik
- rejtett terméknél nem megy levél, csak amikor újra látható lesz
- lemondott rendelésnél a visszakerülő készletről is szólunk
- a termék törlésekor a rá várók listája is törlődik

**`ertekelesek.test.js`** – termékértékelések (új)

- csak az értékelhet, aki megvette és átvette a terméket (vendég 401, nem vásárló és nem teljesített rendelés 403)
- vendégként, ugyanazzal az e-mail címmel leadott rendelés is számít
- jóváhagyás előtt nem látszik; jóváhagyás után megjelenik, az átlag és az eloszlás frissül, az admin e-mailt kap
- módosítás után újra jóváhagyásra vár, és addig kikerül az átlagból; a saját értékelés törölhető
- hibás értékelés: csillag 1–5 között, a szöveg 10–1000 karakter
- admin: elutasítás és törlés; elutasított értékelés nem számít az átlagba
- fiók törlésekor az értékelései is törlődnek, és az átlag újraszámolódik

**`api-dokumentacio.test.js`** – API dokumentáció (Swagger) (új)

- minden API végpont szerepel a `docs/openapi.js`-ben, és csak létező végpont van benne (a `routes` mappa fájljaiból gyűjti ki az útvonalakat)
- minden végpontnak van összefoglalója és címkéje; a védetteknél van 401-es válasz
- a Swagger oldal és a JSON leírás elérhető, saját CSP-vel; a többi útvonalon marad a szigorú CSP

**`arcsokkenes.test.js`** – árcsökkenés-értesítő (új)

- árcsökkenéskor a kedvencnek jelölők e-mailt kapnak, és a régi ár látszik
- többszöri csökkenésnél a legelső ár marad a régi ár; áremeléskor megszűnik
- 30 napnál régebbi árcsökkenést már nem jelzünk
- aki kikapcsolta, nem kap levelet; áremelésnél és rejtett autónál senki
- a beállítás csak igaz/hamis lehet, és bejelentkezés kell hozzá

### 8.4 Frontend unit tesztek (`frontend/src/lib/*.test.js`, Vitest)

A tesztek a böngésző helyett jsdom-ban futnak. A szervert nem hívják meg: a `fetch` és az `apiKeres` kamu függvény.

| Fájl | Tesztek | Mit tesztel |
| --- | :---: | --- |
| `hitel.test.js` | 5 | törlesztőrészlet (0 Ft, kamat nélkül, kézzel számolt érték, futamidő hatása), „havi X Ft-tól” |
| `szurok.test.js` | 13 | URL-ből szűrők, aktív szűrők száma, lista szétbontása, szűrőcímkék (tartományok, évjárat, többes érték, csak minimum vagy csak maximum, megye, telephely), minden címkéhez van törlendő paraméter |
| `webshop.test.js` | 11 | forint formázás, értékelés átlaga, készlet szövege, kompatibilitás szövege, termék URL, üres termékűrlap alapértékei, termék űrlap a szerver adataiból (hiányzó évjárattal is) |
| `auto.test.js` | 14 | autó űrlap (szöveggé alakítás, dátum, igen/nem, telephely), egyedi mezők, előnézet számai, elküldött adatok, formázás, műszaki adatok sorai (LE→kW, kWh, üres sorok kihagyása), Cloudinary kép méret |
| `tarolo.test.js` | 5 | localStorage / sessionStorage írás-olvasás, hibás JSON, elérhetetlen tároló (privát mód) |
| `api.test.js` | 4 | GET sütikkel (Content-Type fejléc nélkül), POST JSON törzzsel, hibaüzenet és státusz a szervertől, nem JSON hibaválasz |
| `useSeo.test.jsx` | 5 | oldal címe, meta adatok, canonical link, noindex, JSON-LD be- és kikerül, alapleírás az Open Graphban, a következő oldalon eltűnő kép és canonical |
| `useKosarEllenorzes.test.jsx` | 7 | üres kosárnál nincs kérés, a kosár, a módok és a kuponkód elküldése, a nem kapható termék kikerül a kosárból (a kapható nem), hibaüzenet, megszakított kérésnél nincs hibaüzenet, az oldal elhagyásakor a kérés megszakad |

### 8.5 E2E tesztek (`frontend/cypress/e2e/*.cy.js`)

A tesztszerver minden teszt előtt visszaállítja az ismert tesztadatokat (3 felhasználó, 4 autó – ebből a Golf ára nemrég csökkent –, 5 alkatrész, 1 telephely, 1 kupon: `TESZT10`, a kipufogó dobon egy jóváhagyott és egy jóváhagyásra váró értékelés). Tesztfelhasználók: `admin@teszt.hu`, `ertekesito@teszt.hu`, `vasarlo@teszt.hu`, jelszó: `Teszt1234`.

| Fájl | Tesztek | Mit tesztel |
| --- | :---: | --- |
| `bejelentkezes_teszt.cy.js` | 7 | belépés a menüből és visszairányítás, hibás jelszó, admin belépés, kijelentkezés, védett oldal; regisztráció e-mail-megerősítéssel, foglalt e-mail-cím |
| `autok.cy.js` | 5 | kínálat és márkaszűrő, adatlap az illő alkatrészekkel, árcsökkenés címke és régi ár, érdeklődés küldése, kedvencek és az árértesítő kapcsolója |
| `webshop.cy.js` | 8 | „Melyik autódhoz?” szűrés, kategória/akció/rendezés, termékoldal; kosár, rendelés utánvéttel, kuponkóddal és átutalással, elfogyott termék a pénztárban |
| `ertekelesek.cy.js` | 4 | „Értesíts, ha újra kapható” feliratkozás és e-mail a készlet feltöltésekor; értékelés a kártyán és a termékoldalon; vásárló értékel, admin jóváhagyja; elutasított értékelés nem jelenik meg |
| `api-dokumentacio.cy.js` | 1 | a Swagger oldal betölt; bejelentkezés nélkül a profil 401, a Swagger oldalon belépve 200 (a végpontok kipróbálhatók) |
| `fizetes.cy.js` | 2 | kártyás fizetés sikeres és lejárt esete (Stripe visszajelzés szimulálásával) |
| `admin.cy.js` | 8 | dashboard, rendeléskezelés e-mail értesítéssel, csomagkövetés (levélben és a vevő rendelésoldalán), készlet és láthatóság, kuponok létrehozása és kikapcsolása, új termék; értékesítő és vásárló jogai |
| `mobil.cy.js` | 8 | mobil menü, kosár és pénztár telefon méreten, süti-tájékoztató |
| `akadalymentesseg.cy.js` | 9 | axe-core ellenőrzés 35 oldalon / nézetben: nyilvános oldalak, webshop (értékelésekkel és elfogyott termékkel is), kosár (kuponnal is) és pénztár, belépés, tartalmi oldalak, 404, mobil menü, fiók fülei, az admin összes füle és a szerkesztők |

Az akadálymentességi teszt első futtatása **33 hibajelzést** adott (szabály × oldal), mind javítva lett:

- a logó linkjének felolvasott neve („Veltrix – főoldal”) nem tartalmazta a látható szöveget („VELTRIX AUTÓK”) – minden oldalon;
- a feliratos kedvenc / összehasonlítás gomb és a kosár ikon neve eltért a látható szövegtől;
- a kosárban és az admin hirdetéslistán a kép-linkeknek nem volt nevük (most a felolvasó átugorja őket, mert a mellettük lévő név ugyanoda visz);
- az „Akció” címke fehér szövegének kontrasztja 2,7:1 volt a 4,5:1 helyett (sötétebb piros háttér lett).

### 8.6 Eredmények

| Tesztcsomag | Tesztek | Sikeres | Sikertelen |
| --- | :---: | :---: | :---: |
| Backend (`npm test`): unit + integrációs | 134 | 132 | 2 (szándékos, T05 és T06) |
| Frontend unit (`npm test`) | 64 | 64 | 0 |
| E2E + akadálymentesség (`npm run e2e`) | 52 | 52 | 0 |

### 8.7 A tesztek által megtalált hibák (példák)

A tesztek fejlesztés közben valódi hibákat is megtaláltak. Néhány példa:

- **Elakadó számlázás:** ha a számla kiállítása egyszer nem sikerült, a „számla készül” jelzés bent maradt az adatbázisban, így az újrapróbálás sem működött. Ezt a `webshop-szamlazas.test.js` vette észre, és javítva lett.
- **Kijelentkezés védett oldalról:** a Fiók oldalról kijelentkezve az oldal a belépésre irányított a főoldal helyett. Ezt a Cypress kijelentkezés-tesztje mutatta ki, és javítva lett.
- **Regisztráció:** a regisztrációs E2E teszt az e-mail-megerősítés bevezetése után elbukott, ezért a tesztet az új folyamathoz igazítottuk.

## 9. Kódlefedettség

A kódlefedettség azt mutatja meg, hogy a tesztek futása közben a kód hány százaléka fut le. A sorlefedettség a lefutott sorokat, az áglefedettség az `if`/`else` ágakat, a függvénylefedettség a meghívott függvényeket számolja.

**Futtatás:** `npm run test:lefedettseg` a `backend` és a `frontend` mappában is. A backend a Node.js beépített mérését használja (a tesztfájlokat nem számolja bele), a frontend a Vitest `v8` mérését, a `src/lib` mappára. A frontend riportja HTML-ben is elkészül: `frontend/coverage/index.html`.

### 9.1 Eredmények

| Rész | Sorok | Ágak | Függvények |
| --- | :---: | :---: | :---: |
| Backend (unit + integrációs, 134 teszt) | **85,2%** | 77,6% | 87,0% |
| Frontend `src/lib` (Vitest, 64 teszt) | **89,4%** | 86,3% | 88,3% |

A backend fontosabb fájljai:

| Fájl | Sorok | Megjegyzés |
| --- | :---: | --- |
| `models/*` | 97–100% | |
| `routes/rendelesRoutes.js` | 92,1% | kosár, rendelés, admin rendeléskezelés |
| `routes/ertekelesRoutes.js` | 96,9% | |
| `routes/fiokRoutes.js` | 90,7% | a mérés előtt 42,5% volt (lásd 9.2) |
| `utils/dashboard.js` | 99,0% | |
| `utils/rendelesek.js` | 94,1% | |
| `utils/ertesitesek.js` | 96,0% | a mérés előtt 52,0% volt |
| `routes/authRoutes.js` | 62,2% | a regisztráció és a jelszó-visszaállítás hibaágai csak részben tesztelve |
| `utils/fizetes.js`, `szamlazas.js`, `cloudinary.js`, `email.js` | 29–63% | **szándékosan alacsony:** a tesztek ezeket kamu függvényre cserélik, hogy ne hívják a Stripe-ot, a Billingót, a Cloudinaryt és az SMTP-t |
| `routes/seoRoutes.js` | 24,2% | robots.txt, sitemap.xml, megosztó oldalak – ehhez nincs backend teszt |

A frontendben a felületet (oldalak, komponensek) a Cypress E2E tesztek ellenőrzik, ezért a unit tesztek lefedettségét csak a `src/lib` mappára mérjük.

### 9.2 Amit a mérés megmutatott

- **A fiók végpontjainak nem volt backend tesztje.** A kedvencek és a mentett keresések végpontjait (`fiokRoutes.js`) csak a Cypress tesztelte, a lefedettség 42,5% volt. Az új `fiok.test.js` (6 teszt) után 90,7%.
- **Az új autóról szóló értesítés nem volt tesztelve.** Az `ertesitesek.js` mentett keresésekre küldött e-mailje egyetlen teszten sem futott le (52,0%). Most egy teszt ellenőrzi, hogy csak az kap levelet, akinek illő keresése van és nem kapcsolta ki (96,0%).
- **Egy hibás feltevés a tesztben:** a kedvencek tesztjébe először azt írtuk, hogy az eladott autó nem jelenik meg. A teszt elbukott, mert az eladott autó szándékosan „Elkelt” jelöléssel látszik, csak a rejtett vagy lejárt hirdetés tűnik el. A tesztet javítottuk, nem a kódot.

A magas lefedettség nem jelenti, hogy a tesztek jók: egy sor lefuthat úgy is, hogy egyetlen ellenőrzés sem nézi az eredményét. Ezt méri a mutációs tesztelés (10. fejezet).
