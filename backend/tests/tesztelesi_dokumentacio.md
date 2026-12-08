# Tesztelési dokumentáció

## 1. A feladat leírása

A tesztelés célja a Veltrix alkalmazás (használtautó-kereskedés és tuning alkatrész webshop) működésének ellenőrzése, három szinten:

- **unit tesztek:** egy-egy függvény önmagában – a backendben (pl. az autó adatainak ellenőrzése, a dashboard számításai, a számla adatai) és a frontendben (formázás, szűrők, hitelszámítás, API-hívás, hookok);
- **integrációs tesztek:** a valódi backend API, valódi (memóriában futó) MongoDB adatbázissal;
- **E2E (végponttól végpontig) tesztek:** a teljes weboldal böngészőben, Cypress-szel;
- **akadálymentességi tesztek:** az oldalak automatikus ellenőrzése az axe-core-ral (WCAG 2.1 A és AA);
- **a tesztek mérése:** kódlefedettség (9. fejezet), mutációs tesztelés a tesztek minőségére (10. fejezet), és terheléses teszt a szerver teljesítményére (11. fejezet);
- **biztonsági tesztek:** támadási kísérletek az API és a felület ellen (12. fejezet);
- **Lighthouse-mérés:** teljesítmény, akadálymentesség, bevált gyakorlatok és SEO a böngészőben (13. fejezet).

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
| `npm run test:mutacios` | `backend` | a backend mutációs tesztelése, kb. 9 perc (10.5 pont) |
| `npm run test:lighthouse` | `frontend` | Lighthouse-mérés, kb. 2 perc (13. fejezet) |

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

**`ertekelesek.test.js`** – értékelések és készlet-értesítés segédfüggvényei (új; kibővítve az átlag, az eloszlás és a „megvette-e” lekérdezés kamu adatbázissal futó tesztjeivel)

- név rövidítése: vezetéknév + a keresztnév kezdőbetűje
- értékelés ellenőrzése: csillag egész 1 és 5 között, szöveg 10–1000 karakter
- készlet-értesítés: az e-mail cím kisbetűs és szóköz nélküli, a rosszat elutasítja

**`kuponok.test.js`** – a kuponok szabályai adatbázis nélkül (új, a mutációs teszteléshez)

- kód tisztítása; kedvezmény: százalék kerekítve, fix összeg legfeljebb a termékek ára
- kupon ellenőrzése: nem létező és kikapcsolt kupon, érvényesség kezdete és vége pont a határnapon, felhasználási korlát, minimális rendelés pont a határon
- felhasználás atomi feltétellel (csak aktív kuponra, csak a korlátig), visszaadás nulla alá nem
- admin űrlap: jó adatok, határértékek (1 Ft, 90%, egyszer használható, csak kezdet / csak vég), hibás adatok, a `null` dátum nem lehet 1970

**`webshop.test.js`** – a webshop számolásai adatbázis nélkül (új)

- egységár: akciós ár, egyenlő árnál nincs akció
- kosár tisztítása: csak 24 hexadecimális karakteres, szöveges azonosító (tömbben küldött sem), pozitív egész mennyiség; összeadás, darabonként max. 99, max. 30 tétel
- fizetési módok a szállítási módhoz, kártya csak beállított Stripe-pal
- rendelés összege, utánvét díja, ingyenes szállítás pont 100 000 Ft-tól, a kupon levonása után számolva

**`jogosultsagok.test.js`** – a szerepkörök jogai (új)

- ismeretlen jog vagy szerepkör: nincs jog; a vásárlónak nincs munkatársi joga; az adminnak minden; az értékesítő pontos jogai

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

- jogosultsági mátrix: 35 védett végpont × 4 szerepkör (vendég, vásárló, értékesítő, admin)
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

**`vevoi-lemondas.test.js`** – lemondás a vevő részéről (új)

- a kulccsal lemondja: készlet és kupon visszakerül, a vevő és a bolt is e-mailt kap; másodszor 409
- kulcs nélkül, rossz kulccsal vagy más fiókból nem lehet; a saját fiókjából kulcs nélkül is
- feladott rendelést már nem mondhat le
- kifizetett kártyás rendelésnél visszatérítés; ha az nem sikerül, nincs lemondva
- fizetésre váró kártyás rendelésnél a nyitott Stripe fizetési oldal lezárul
- ha egy lemondott rendelésre mégis befut a fizetés, a webhook automatikusan visszatéríti (számla nem készül)

**`mentett-cim.test.js`** – mentett címek (új)

- kérésre elmenti a telefonszámot és a címeket, a profilban visszakapja
- kérés nélkül vagy vendégként nem ment
- személyes átvételnél a korábbi szállítási cím megmarad
- hibás rendelésnél nem ment; a mentett címek törölhetők (vendégnek 401)

**`biztonsag.test.js`** – biztonsági tesztek (új, lásd a 12. fejezetet)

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
| `animacio.test.js` | 9 | csökkentett mozgás felismerése; felpörgő szám: 0-ról a pontos célértékig, csak változáskor (végösszeg), csökkentett mozgásnál azonnal; a kosárba repülés kimarad, ha nem kell; az oldalátmenet kulcsa (a szép cím ugyanaz az oldal) |
| `useKosarEllenorzes.test.jsx` | 7 | üres kosárnál nincs kérés, a kosár, a módok és a kuponkód elküldése, a nem kapható termék kikerül a kosárból (a kapható nem), hibaüzenet, megszakított kérésnél nincs hibaüzenet, az oldal elhagyásakor a kérés megszakad |

### 8.5 E2E tesztek (`frontend/cypress/e2e/*.cy.js`)

A tesztszerver minden teszt előtt visszaállítja az ismert tesztadatokat (3 felhasználó, 4 autó – ebből a Golf ára nemrég csökkent –, 5 alkatrész, 1 telephely, 1 kupon: `TESZT10`, a kipufogó dobon egy jóváhagyott és egy jóváhagyásra váró értékelés). Tesztfelhasználók: `admin@teszt.hu`, `ertekesito@teszt.hu`, `vasarlo@teszt.hu`, jelszó: `Teszt1234`.

| Fájl | Tesztek | Mit tesztel |
| --- | :---: | --- |
| `bejelentkezes_teszt.cy.js` | 7 | belépés a menüből és visszairányítás, hibás jelszó, admin belépés, kijelentkezés, védett oldal; regisztráció e-mail-megerősítéssel, foglalt e-mail-cím |
| `autok.cy.js` | 5 | kínálat és márkaszűrő, adatlap az illő alkatrészekkel, árcsökkenés címke és régi ár, érdeklődés küldése, kedvencek és az árértesítő kapcsolója |
| `webshop.cy.js` | 10 | „Melyik autódhoz?” szűrés, kategória/akció/rendezés, termékoldal; kosár, rendelés utánvéttel, kuponkóddal és átutalással, mentett címek, lemondás a vevő részéről, elfogyott termék a pénztárban |
| `animaciok.cy.js` | 4 | a termék képe berepül a kosárba, a számok a pontos értéken állnak meg, a kedvenc szív megpattan; csökkentett mozgásnál nincs animáció |
| `biztonsag.cy.js` | 1 | XSS: a véleményben és az érdeklődésben küldött HTML/JavaScript szövegként jelenik meg a vásárlói és az admin felületen |
| `ertekelesek.cy.js` | 4 | „Értesíts, ha újra kapható” feliratkozás és e-mail a készlet feltöltésekor; értékelés a kártyán és a termékoldalon; vásárló értékel, admin jóváhagyja; elutasított értékelés nem jelenik meg |
| `api-dokumentacio.cy.js` | 1 | a Swagger oldal betölt; bejelentkezés nélkül a profil 401, a Swagger oldalon belépve 200 (a végpontok kipróbálhatók) |
| `fizetes.cy.js` | 2 | kártyás fizetés sikeres és lejárt esete (Stripe visszajelzés szimulálásával) |
| `admin.cy.js` | 8 | dashboard, rendeléskezelés e-mail értesítéssel, csomagkövetés (levélben és a vevő rendelésoldalán), készlet és láthatóság, kuponok létrehozása és kikapcsolása, új termék; értékesítő és vásárló jogai |
| `mobil.cy.js` | 8 | mobil menü, kosár és pénztár telefon méreten, süti-tájékoztató |
| `akadalymentesseg.cy.js` | 10 | axe-core ellenőrzés 37 oldalon / nézetben: nyilvános oldalak, webshop (értékelésekkel és elfogyott termékkel is), kosár (kuponnal is) és pénztár, a vevő rendelésoldala csomagkövetéssel, belépés, tartalmi oldalak, 404, mobil menü, fiók fülei, az admin összes füle (a rendeléskártyával is) és a szerkesztők |

Az akadálymentességi teszt első futtatása **33 hibajelzést** adott (szabály × oldal), mind javítva lett:

- a logó linkjének felolvasott neve („Veltrix – főoldal”) nem tartalmazta a látható szöveget („VELTRIX AUTÓK”) – minden oldalon;
- a feliratos kedvenc / összehasonlítás gomb és a kosár ikon neve eltért a látható szövegtől;
- a kosárban és az admin hirdetéslistán a kép-linkeknek nem volt nevük (most a felolvasó átugorja őket, mert a mellettük lévő név ugyanoda visz);
- az „Akció” címke fehér szövegének kontrasztja 2,7:1 volt a 4,5:1 helyett (sötétebb piros háttér lett).

### 8.6 Eredmények

| Tesztcsomag | Tesztek | Sikeres | Sikertelen |
| --- | :---: | :---: | :---: |
| Backend (`npm test`): unit + integrációs | 187 | 185 | 2 (szándékos, T05 és T06) |
| Frontend unit (`npm test`) | 73 | 73 | 0 |
| E2E + akadálymentesség (`npm run e2e`) | 60 | 60 | 0 |

### 8.7 A tesztek által megtalált hibák (példák)

A tesztek fejlesztés közben valódi hibákat is megtaláltak. Néhány példa:

- **Elakadó számlázás:** ha a számla kiállítása egyszer nem sikerült, a „számla készül” jelzés bent maradt az adatbázisban, így az újrapróbálás sem működött. Ezt a `webshop-szamlazas.test.js` vette észre, és javítva lett.
- **Kijelentkezés védett oldalról:** a Fiók oldalról kijelentkezve az oldal a belépésre irányított a főoldal helyett. Ezt a Cypress kijelentkezés-tesztje mutatta ki, és javítva lett.
- **Elveszett gépelés az autó adatlapján:** az oldalátmenet bevezetése után az `autok.cy.js` érdeklődés-tesztje elbukott. Az adatlap a rövid címről (`/autok/<id>`) átirányít a szép címre, és az átmenet ezt új oldalnak vette, így az egész oldal újraépült – a teszt (és egy felhasználó) épp gépelt szövege elveszett. Most az átmenet az azonosító alapján dönt, és ezt egy unit teszt is ellenőrzi.
- **Üres pénztár közvetlen oldalbetöltéskor:** a kézikönyv képernyőképeinek készítésekor derült ki, hogy ha a pénztárt oldalfrissítéssel nyitják meg, a név, az e-mail és a mentett címek mezői üresek maradnak. A pénztár ugyanis előbb jelent meg, mint ahogy kiderült, ki van bejelentkezve. A pénztár most megvárja ezt, és a `webshop.cy.js` mentett címes tesztje közvetlen oldalbetöltés után ellenőrzi a kitöltött mezőket.
- **Regisztráció:** a regisztrációs E2E teszt az e-mail-megerősítés bevezetése után elbukott, ezért a tesztet az új folyamathoz igazítottuk.

## 9. Kódlefedettség

A kódlefedettség azt mutatja meg, hogy a tesztek futása közben a kód hány százaléka fut le. A sorlefedettség a lefutott sorokat, az áglefedettség az `if`/`else` ágakat, a függvénylefedettség a meghívott függvényeket számolja.

**Futtatás:** `npm run test:lefedettseg` a `backend` és a `frontend` mappában is. A backend a Node.js beépített mérését használja (a tesztfájlokat nem számolja bele), a frontend a Vitest `v8` mérését, a `src/lib` mappára. A frontend riportja HTML-ben is elkészül: `frontend/coverage/index.html`.

### 9.1 Eredmények

| Rész | Sorok | Ágak | Függvények |
| --- | :---: | :---: | :---: |
| Backend (unit + integrációs, 187 teszt) | **86,8%** | 79,8% | 88,0% |
| Frontend `src/lib` (Vitest, 64 teszt) | **89,9%** | 88,2% | 88,3% |

(Az első mérésnél, 134 backend és 54 frontend teszttel: backend 85,2% / 77,6% / 87,0%, frontend 89,4% / 86,3% / 88,3%.)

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

## 10. Mutációs tesztelés

A mutációs tesztelés a **tesztek minőségét** méri. A Stryker apró hibákat tesz a kódba (ezek a „mutánsok”), például `<=` helyett `<`, `true` helyett `false`, egy feltétel helyett `true`, vagy kitöröl egy utasítást. Minden mutánsra lefuttatja a teszteket:

- ha valamelyik teszt elbukik, a mutánst **elkapták** (killed) – a tesztek észrevették a hibát;
- ha minden teszt átmegy, a mutáns **túlélt** (survived) – ott a tesztek nem ellenőriznek elég alaposan;
- a **mutációs pontszám** az elkapott mutánsok aránya.

**Futtatás:** `npm run test:mutacios` a `frontend` mappában (kb. 15–18 perc, 4 párhuzamos folyamattal). A vizsgált kód a `src/lib` mappa, mert a unit tesztek ezt tesztelik. A HTML riport a `frontend/reports/mutacios/index.html` fájlban készül el, ott soronként látszik minden mutáns. Eszköz: Stryker 10 a `@stryker-mutator/vitest-runner` bővítménnyel. Windowson a `mutacios-inditas.js` indítja, a kisbetűs meghajtójel miatt (ugyanaz a gond, mint a Vitestnél).

### 10.1 Első futás

| | Érték |
| --- | :---: |
| Mutánsok száma | 1329 |
| Elkapott | 650 |
| Túlélt | 558 |
| Le sem futott kód (nincs teszt rá) | 95 |
| Mutációs pontszám | **49,9%** |

Ugyanerre a kódra a **sorlefedettség 89%** volt. A különbség azt mutatja, hogy a tesztek sok kódot lefuttatnak, de nem mindent ellenőriznek.

A túlélők típus szerint: 365 szövegcsere (pl. egy felirat vagy hibaüzenet átírása), 73 tömb kiürítése, 47 feltétel, 34 objektum, 17 logikai érték, 7 kitörölt utasításblokk, 5 logikai operátor, 4 aritmetikai és 3 összehasonlító operátor. A szövegcserék nagy része a `src/lib/auto.js` mezőfeliratai, ezek kevésbé fontosak. A `ceg.js` és az `autoValasztasiLehetosegek.js` csak állandó adatot tartalmaz, ezeket a második futástól kihagytuk.

### 10.2 Amit a túlélők megmutattak, és a javítás

A logikai túlélőkre (feltétel, összehasonlítás, utasítás törlése) célzott teszteket írtunk:

| Túlélő mutáns | Mit jelentett | Új ellenőrzés |
| --- | --- | --- |
| `api.js`: `if (opciok.body !== undefined)` → `if (true)` | GET kérésnél is elküldenénk a `Content-Type` fejlécet, és egy teszt sem nézte | GET kérésnél nincs fejléc |
| `szurok.js`: `minAr \|\| maxAr` → `minAr && maxAr` | ha csak minimum vagy csak maximum ár van, eltűnne a szűrőcímke | csak minimum / csak maximum ár |
| `szurok.js`: a megye és a telephely címke kitörlése | ezekre egyáltalán nem volt teszt | megye- és telephelycímke |
| `webshop.js`: `univerzalis: false` → `true` | az új termék alapból „univerzális” lenne | az üres űrlap alapértékei |
| `useSeo.js`: `leiras \|\| ALAP_LEIRAS` → `leiras && …` | leírás nélküli oldalon üres lenne a megosztási leírás | alapleírás az Open Graphban |
| `useSeo.js`: a régi meta törlésének kitörlése | oldalváltáskor bent maradna az előző oldal képe | a következő oldalon eltűnik |
| `useKosarEllenorzes.js`: `error.name !== 'AbortError'` → `true` | oldalváltáskor (megszakított kérésnél) hibaüzenet jelenne meg | megszakított kérésnél nincs hiba |
| `useKosarEllenorzes.js`: a kérés megszakításának kitörlése | az elhagyott oldal kérése tovább futna | az oldal elhagyásakor a kérés megszakad |
| `useKosarEllenorzes.js`: az üres kosár ellenőrzésének kitörlése | a teszt túl korán nézett (a kérés 200 ms késéssel menne) | a teszt kivárja a késleltetést |

### 10.3 Második futás

| Fájl | Első futás | Második futás |
| --- | :---: | :---: |
| `useKosarEllenorzes.js` | 67,4% | **91,8%** |
| `useSeo.js` | 75,0% | **90,6%** |
| `hitel.js` | 95,5% | 95,5% |
| `tarolo.js` | 88,9% | 88,9% |
| `api.js` | 64,3% | 67,9% |
| `szurok.js` | 61,6% | 65,5% |
| `webshop.js` | 59,5% | 62,7% |
| `auto.js` | 39,2% | 39,2% (főleg mezőfeliratok) |
| **Összesen** (1273 mutáns) | 49,9% | **54,8%** |

A frontend unit tesztek száma közben 54-ről 64-re nőtt.

### 10.4 Egyenértékű és megmaradt mutánsok

- **Egyenértékű mutáns:** a `hitel.js`-ben a `hitelosszeg <= 0` → `hitelosszeg < 0` csere túlélt, de ez nem a tesztek hibája. 0 Ft hitelnél a képlet amúgy is 0-t ad, így a program ugyanúgy működik. Az ilyen mutánst egyik teszt sem tudja elkapni.
- **Hasonló eset a `useSeo.js`-ben:** a JSON-LD nélküli oldalon a `JSON.stringify(undefined)` üres értéket ad, ezért ott a feltétel elhagyása nem változtat semmin.
- **Megmaradt:** az `api.js` első sora a környezeti változóból (`VITE_API_URL`) leveszi a záró `/` jelet. Ez a modul betöltésekor egyszer fut le, a tesztben nehezen állítható be. A `useSeo.js`-ben a „ha még nincs meta címke, hozd létre” feltétel mutánsa egy második, ugyanolyan címkét hozna létre; erre még írható teszt.
- **Tanulság:** a pontszámot nem érdemes 100%-ig hajszolni, mert a szövegcserék és az egyenértékű mutánsok miatt ez nem is lehetséges. A logikai túlélőket viszont érdemes egyenként megnézni, mert ezek valódi hiányt mutatnak.

### 10.5 A backend mutációs tesztelése

**Futtatás:** `npm run test:mutacios` a `backend` mappában (kb. 9 perc). A `node:test` keretrendszerhez nincs külön Stryker-bővítmény, ezért a „command” futtatót használjuk: minden mutánsra lefut a 4 unit tesztfájl (`kuponok`, `webshop`, `jogosultsagok`, `ertekelesek`; együtt kb. 1 másodperc). A vizsgált kód a legfontosabb üzleti logika: a kuponok, a rendelés összege és a kosár (`webshop.js` számoló része), az értékelések és a jogosultságok. Az integrációs tesztek (adatbázissal) mutánsonként túl lassúak lennének, ezért ezekhez a részekhez gyors unit teszteket írtunk, ahol az adatbázist kamu Mongoose metódusok helyettesítik.

| Fájl | 1. futás | 2. futás |
| --- | :---: | :---: |
| `jogosultsagok.js` | 100% | 100% |
| `kuponok.js` | 95,3% | **99,6%** |
| `webshop.js` (kosár, összegek) | 92,9% | 96,4% |
| `ertekelesek.js` | 89,6% | **100%** |
| **Összesen** (500 mutáns) | **94,0%** | **98,8%** |

A backend pontszáma sokkal jobb a frontendénél, mert ezek a tesztek eleve a határeseteket célozták (pont a lejárat napja, pont a korlát, pont az ingyenes szállítás határa).

Amit az első futás túlélői megmutattak:

- **Tömbben küldött kosár-azonosító:** a kosár azonosító-ellenőrzésénél a „szöveg-e” vizsgálat elhagyása nem bukott el egy teszten sem. A reguláris kifejezés a `[azonosító]` tömböt is szöveggé alakítja, így átmenne rajta; most teszt ellenőrzi, hogy a tömböt elutasítjuk.
- **A `null` dátum 1970 lenne:** ha a kupon érvényességének kezdete `null`-ként érkezik, a mutáns 1970. január 1-jét mentené. A teszt eddig csak azt nézte, hogy nincs hibaüzenet, a mentett értéket nem.
- **Csak kezdő vagy csak záró dátum:** a „kezdet a vég előtt” ellenőrzés mutánsai egy olyan kupont is elutasítottak volna, aminek csak az egyik dátuma van megadva.
- **Határértékek:** a 10 és 1000 karakteres vélemény, az 1 Ft-os kedvezmény és az egyszer használható kupon határeseteire nem volt teszt.

A megmaradt 6 túlélőből 5 egyenértékű mutáns (pl. `kedvezmeny > osszeg` → `>=`: egyenlőségnél ugyanazt az értéket állítja be; a ciklus feltételének mutánsai a hiányzó elemeket amúgy is kihagyják).

## 11. Terheléses teszt

A terheléses teszt azt méri, hány kérést bír a szerver másodpercenként, és mennyire lassul közben.

**Futtatás:** `npm run test:terheles` a `backend` mappában (kb. 1,5 perc). A `backend/tests/terheles/terheles.js`:

- saját, memóriában futó MongoDB-t indít (az éles adatokhoz nem nyúl), és feltölti 300 autóval és 200 alkatrésszel;
- a szervert külön folyamatban indítja, hogy a terhelést küldő program ne lassítsa;
- minden végpontot **10 másodpercig terhel, 20 egyidejű kapcsolattal** (eszköz: autocannon 8);
- a kéréskorlátozók számlálóit közben folyamatosan nullázza, különben a szerver a terhelést támadásnak látná, és 429-es választ adna (ami élesben a kívánt működés).

**Elvárás:** egyetlen hibás válasz se legyen, és a kérések 99%-a 1 másodpercen belül megérkezzen. A program sikertelen kilépési kóddal áll le, ha valamelyik végpont nem felel meg.

### 11.1 Eredmények

Gép: Intel Core i3-8100 (4 szál), Node.js 24; a szerver, az adatbázis és a terhelést küldő program ugyanazon a gépen futott.

| Végpont | Kérés/s (átlag) | Válaszidő p50 (ms) | p97,5 (ms) | p99 (ms) | Összes kérés | Hibás | Eredmény |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Állapot (`/api/health`) | 6104 | 2 | 6 | 8 | 67 137 | 0 | megfelelt |
| Kínálat, 1. oldal | 232 | 84 | 105 | 113 | 2 318 | 0 | megfelelt |
| Kínálat szűrve (BMW, max. 5 M Ft) | 240 | 81 | 107 | 124 | 2 401 | 0 | megfelelt |
| Autó adatlap | 306 | 63 | 87 | 133 | 3 057 | 0 | megfelelt |
| Webshop: „Melyik autódhoz?” | 314 | 60 | 94 | 111 | 3 136 | 0 | megfelelt |
| Kosár ellenőrzése (POST) | 572 | 33 | 42 | 49 | 5 722 | 0 | megfelelt |

A p50 a medián válaszidő (a kérések fele ennél gyorsabb), a p99 azt mutatja, hogy a kérések 99%-a ennyi idő alatt megjött.

### 11.2 Értékelés

- **Minden végpont megfelelt:** 83 771 kérésből egy sem volt hibás, és a leglassabb végpont 99. percentilise is 133 ms volt.
- Az adatbázis nélküli `/api/health` több mint 6000 kérést bír másodpercenként. Ez mutatja, mennyit visz el maga az Express és a biztonsági köztes rétegek (helmet, munkamenet); a többi végpontnál az adatbázis-lekérdezés a meghatározó.
- **A kínálat a leglassabb** (kb. 230 kérés/s). Egy kérés két lekérdezést futtat (a találatok száma és az oldal autói), rendez, és a telephelyet is betölti. Ha élesben lassú lenne, erre lehetne gyorsítótárat tenni.
- **A kosár ellenőrzése gyors** (572 kérés/s), mert csak a kosárban lévő néhány terméket kérdezi le azonosító alapján.
- **Korlátok:** élesben az adatbázis (MongoDB Atlas) a hálózaton keresztül érhető el, ami kérésenként néhányszor 10 ms-mal növeli a válaszidőt. A mérés ugyanazon a gépen futott, ezért az eredmény a szerver saját teljesítményét mutatja, nem a felhasználó által tapasztalt sebességet. Egy átlagos kis webshop forgalma (másodpercenként néhány kérés) ennek csak töredéke.

## 12. Biztonsági tesztelés

A biztonsági tesztek támadási kísérleteket hajtanak végre, és azt ellenőrzik, hogy a rendszer ellenáll-e. Két része van:

- `backend/tests/integracio/biztonsag.test.js` (14 teszt, az API ellen, a `npm test` része);
- `frontend/cypress/e2e/biztonsag.cy.js` (1 teszt, a böngészőben, a `npm run e2e` része).

A témák az OWASP Top 10 leggyakoribb webes sebezhetőségeit követik (injekció, hozzáférés-vezérlés, XSS, biztonsági beállítások).

### 12.1 Tesztesetek

| Terület | Támadási kísérlet | Elvárt eredmény | Eredmény |
| --- | --- | --- | --- |
| NoSQL-injekció | belépés `{"email": {"$ne": null}, "jelszo": {"$ne": null}}` és `$regex` | 400/401, nem lép be | megfelelt |
| NoSQL-injekció | jelszó-visszaállítás és e-mail megerősítés operátoros tokennel | 400, a jelszó nem változik | megfelelt |
| NoSQL-injekció | operátoros e-mail az elfelejtett jelszónál | nem megy ki levél | megfelelt |
| NoSQL-injekció | operátoros termékazonosító, kuponkód, telephely a kosárban és a rendelésben | nincs 500, nem kerül be termék, nincs kedvezmény | megfelelt |
| NoSQL-injekció | `?marka[$ne]=x&lathato=false` a kínálatban | a rejtett autó nem jelenik meg | megfelelt |
| ReDoS / regex | `(a+)+$ .* [` keresőszó és `.*` márka | 200, nincs találat, 2 s alatt | megfelelt |
| XSS (tárolt) | `<img src=x onerror=…><script>…</script>` a véleményben | változatlan szöveg, JSON válasz, `nosniff`, szigorú CSP | megfelelt |
| XSS (megjelenítés) | ugyanez a véleményben és az érdeklődésben (Cypress) | szövegként látszik, nem fut le, nincs `alert` | megfelelt |
| Hozzáférés | más vevő rendelése üres, rossz, tömbben küldött kulccsal, más fiókból; számla, lemondás | 404 | megfelelt |
| Hozzáférés | más vevő értékelésének törlése vagy felülírása | 404 / 403 | megfelelt |
| Mezők becsempészése | `statusz: "admin"` a profilban és a beállításoknál | a szerepkör nem változik | megfelelt |
| Mezők becsempészése | `ertekelesAtlag`, `eladottDb` a termék gyors módosításában | nem változik | megfelelt |
| Mezők becsempészése | `egysegar: 1`, `vegosszeg: 1`, `statusz: "teljesitve"`, `fizetes.statusz: "fizetve"` a rendelésben | a szerver számol, az állapot „új”, nem fizetett | megfelelt |
| Túl nagy kérés | 7 MB-os JSON | 413 | megfelelt |
| Hibás kérés | félbevágott JSON | 400, belső részlet nélkül | megfelelt |
| Túl sok elem | 1000 tétel 1 000 000 darabbal | max. 30 tétel, darabonként max. 99 | megfelelt |
| Belső hibaüzenet | 500-as hiba élesben (`NODE_ENV=production`) | általános üzenet, a részlet csak a naplóba | **elsőre nem felelt meg – javítva** |
| Jelszópróbálgatás | 5 rossz jelszó után a helyes | 429 | megfelelt |
| Kéréskorlátozás | 11 rendelés, 6 regisztráció, 21 értesítő-feliratkozás | 429 és `Retry-After` | megfelelt |
| Fejlécek | `X-Powered-By`, `X-Frame-Options`, `nosniff`, `frame-ancestors` | nincs / DENY / van / 'none' | megfelelt |
| Süti | munkamenet süti | `HttpOnly`, `SameSite=Lax`, vendégnek nincs süti | megfelelt |
| CORS | kérés idegen `Origin`-ről | nem kap engedélyt (sem `*`-ot, sem a saját címét) | megfelelt |

### 12.2 Talált és javított hibák

- **A belső hibaüzenet kikerült a válaszba.** Váratlan (500-as) hibánál a válasz a hiba szövegét is tartalmazta (pl. „Hiba: connect ECONNREFUSED 10.0.0.5:27017”). Ez a belső felépítésről árulhat el részleteket egy támadónak. Javítás: élesben a válaszban csak egy általános üzenet van, a részletek a szerver naplójába kerülnek. Ugyanez a hiba három másik helyen is megvolt (felhasználók kezelése, kijelentkezés), ezeket is javítottuk.
- **Fizetés egy már lemondott rendelésre.** A vevői lemondás fejlesztése közben derült ki: ha egy kártyás rendelést fizetés előtt lemondtak, de a vevőnél nyitva maradt a Stripe fizetőoldal, és ott fizetett, a rendszer a lemondott rendelést fizetettnek jelölte és számlát készített. Javítás: lemondáskor a fizetőoldal lezárul, és ha mégis befut egy fizetés, a rendszer automatikusan visszatéríti.

### 12.3 A tesztek hitelessége

Egy biztonsági tesztnél fontos, hogy valódi sebezhetőség esetén tényleg elbukjon. Ezt kipróbáltuk: a vélemény kiírását ideiglenesen veszélyesre írtuk át (`dangerouslySetInnerHTML`), és a `biztonsag.cy.js` elbukott. A javított kódon átmegy. A 12.1 táblázat „elsőre nem felelt meg” sora pedig valódi hibát talált.

A tesztek írása közben két hibás elvárást is javítani kellett (nem a kódot): a CORS-csomag fix engedélyezett címnél mindig a saját címünket küldi vissza (ez biztonságos, mert a böngésző a támadó oldalán nem adja oda a választ), és a belépési tiltás számlálóját a tesztek között nullázni kell.

## 13. Lighthouse-mérés

A Google Lighthouse a böngészőben méri az oldal teljesítményét, akadálymentességét, a „bevált gyakorlatokat” (pl. konzolhibák, biztonság) és a keresőoptimalizálást (SEO), 0–100 pontos skálán.

**Futtatás:** `npm run test:lighthouse` a `frontend` mappában (kb. 2 perc). A `lighthouse-meres.js` éles buildet készít, elindítja az E2E tesztszervert (mintaadatokkal) és a `vite preview`-t, majd a Lighthouse 13-mal megméri a főoldalt, a kínálatot és egy termékoldalt **mobil** (lassított 4G-hálózat és processzor) és **asztali** nézetben. A HTML riportok a `frontend/reports/lighthouse` mappába kerülnek.

### 13.1 Első mérés és a talált hibák

| Oldal | Nézet | Teljesítmény | Akadálymentesség | Bevált gyakorlatok | SEO | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Főoldal | mobil | 84 | 100 | 96 | 92 | 0 |
| Kínálat | mobil | 95 | 100 | 96 | 100 | 0 |
| Termékoldal | mobil | 83 | 100 | 96 | 100 | **0,317** |
| Főoldal | asztali | 99 | 100 | 96 | 100 | 0 |
| Kínálat | asztali | 100 | 100 | 96 | 100 | 0 |
| Termékoldal | asztali | 81 | 100 | 96 | 100 | **0,401** |

(Az első mérés közben a gépen a mutációs teszt is futott, ezért a teljesítményszámok ott pontatlanok; a hibák viszont ettől függetlenek.)

| Hiba | Ok | Javítás |
| --- | --- | --- |
| Konzolhiba minden oldalon | az oldal betöltésekor a `/api/auth/profil` vendégnek 401-et adott, amit a böngésző hibaként naplóz | új `/api/auth/munkamenet` végpont, ami vendégnek is 200-at ad (`felhasznalo: null`) |
| A termékoldal elcsúszik (CLS 0,32–0,40) | amíg a termék töltődött, a betöltő felület rövid volt, a lábléc feljebb látszott, majd leugrott | a betöltő felület kitölti a képernyőt |
| Renderelést blokkoló külső CSS (kb. 0,9 s) | a betűtípusok a Google Fonts-ról jöttek | saját betűtípusok (`@fontsource`); mellékhatásként a látogató IP-címe sem jut el a Google-hoz (az adatkezelési tájékoztató is frissült) |
| Konzolhiba a javítás után (CSP) | a Vite a kis fontfájlokat `data:` URL-ként beágyazta, amit a szigorú CSP (`font-src 'self'`) tilt | a fontokat nem ágyazzuk be (a CSP-t nem lazítottuk) |
| Lassú nyitókép mobilon | a böngésző az 1200 px-es képet töltötte le egy 390 px széles helyre | `srcSet` (474, 736, 1200 px) és `fetchPriority="high"` |
| SEO: érvénytelen robots.txt (egy mérésnél) | a `vite preview` nem továbbította a robots.txt-t a backendnek, és a mérés közbeni terhelésnél időtúllépés lett | a preview is továbbítja (mint a fejlesztői szerver) |
| Akadálymentesség 100 → 96 a mikroanimációk után | a görgetésre előtűnő szekciók 15%-os átlátszóságról indultak; a képernyőn kívüli szöveg így alig látszott (kontraszt 1,3–1,5) | az előtűnés csak mozgat, nem halványít; újra 100 pont minden oldalon |

### 13.2 Mérés a javítások után

| Oldal | Nézet | Teljesítmény | Akadálymentesség | Bevált gyakorlatok | SEO | FCP | LCP | TBT | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Főoldal | mobil | 88 | 100 | 100 | 100 | 0,8 s | 3,9 s | 80 ms | 0 |
| Kínálat | mobil | 100 | 100 | 100 | 100 | 0,8 s | 0,8 s | 80 ms | 0 |
| Termékoldal | mobil | 99 | 100 | 100 | 100 | 0,8 s | 0,8 s | 110 ms | 0 |
| Főoldal | asztali | 99 | 100 | 100 | 100 | 0,2 s | 0,9 s | 0 ms | 0,001 |
| Kínálat | asztali | 100 | 100 | 100 | 100 | 0,2 s | 0,7 s | 0 ms | 0,001 |
| Termékoldal | asztali | 100 | 100 | 100 | 100 | 0,2 s | 0,8 s | 0 ms | 0,001 |

FCP: az első tartalom megjelenése; LCP: a legnagyobb tartalmi elem (pl. a nyitókép) megjelenése; TBT: mennyi ideig nem reagál az oldal a betöltés közben; CLS: mennyit ugrál az elrendezés (0,1 alatt jó).

**Ami maradt:** a főoldal mobilon 88 pontos, mert a nyitókép (LCP) egy külső szerverről jön, és mivel az oldalt a JavaScript rajzolja ki, a böngésző csak a JavaScript lefutása után kezdi letölteni. A lassított mobilhálózaton ez kb. 3,9 s. Javítani úgy lehetne, ha a képet a saját szerverünkről szolgálnánk ki, és az `index.html`-ben előre jeleznénk a böngészőnek (preload). Ehhez a kép felhasználási jogát is tisztázni kell, ezért ezt a csapatra hagytuk.

**Korlátok:** a mérés a gépen futó szerverrel, tesztadatokkal készült (a képek egyszerű mintaképek). Éles tárhelyen a tömörítés (gzip/brotli) gyorsít, a hálózati késés lassít; a valódi fotók nagyobbak.

