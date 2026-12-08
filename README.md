# Veltrix Autók

Használtautó-kereskedés weboldala tuning alkatrész webshoppal.

- **Autókínálat:** szűrés, autó adatlap, kedvencek, összehasonlítás, mentett keresések e-mail értesítéssel, érdeklődés küldése. Ha egy kedvenc autó ára csökken, a vevő e-mailt kap, a kártyán pedig „Árcsökkenés” címke és a régi ár látszik.
- **Webshop:** tuning alkatrészek „Melyik autódhoz?” szűréssel, vásárlói értékelésekkel és „Értesíts, ha újra kapható” funkcióval. Van kosár, kuponkód és pénztár (bejelentkezve mentett címekkel), a fizetés lehet kártyás (Stripe), átutalásos, utánvétes vagy személyes. A rendelésekről automatikusan számla készül (Billingo), ami PDF-ben le is tölthető; a csomag követhető, és a vevő a feladásig maga is lemondhatja a rendelését.
- **Dokumentáció:** [felhasználói kézikönyv](docs/felhasznaloi_kezikonyv.md) (vásárlóknak és munkatársaknak, képernyőképekkel), [architektúra és adatbázis](docs/architektura.md) (ábrákkal), [tesztelési dokumentáció](backend/tests/tesztelesi_dokumentacio.md), API dokumentáció a `/api-docs` címen.
- **Kereskedői felület:** dashboard (bevétel, készlet, statisztika), hirdetések, rendelések, alkatrészek, érdeklődések, telephelyek és felhasználók kezelése. Két munkatársi szerepkör van: admin és értékesítő.

## Tartalom

1. [Technológiák](#technológiák)
2. [Mappaszerkezet](#mappaszerkezet)
3. [Telepítés és indítás](#telepítés-és-indítás)
4. [Környezeti változók (.env)](#környezeti-változók-env)
5. [Hasznos parancsok](#hasznos-parancsok)
6. [API dokumentáció (Swagger)](#api-dokumentáció-swagger)
7. [Tesztek](#tesztek)
8. [Szerepkörök és jogosultságok](#szerepkörök-és-jogosultságok)
9. [Fizetés, számlázás, automatikus takarítás](#fizetés-számlázás-automatikus-takarítás)
10. [Élesítés](#élesítés)

## Technológiák

| Rész | Technológia |
| --- | --- |
| Backend | Node.js 22+ (fejlesztve 24-gyel), Express 5, Mongoose 9 (MongoDB), express-session + connect-mongo |
| Frontend | React 19, Vite 8, React Router 7, saját betűtípusok (@fontsource, Google Fonts nélkül) |
| Képek | Cloudinary |
| Fizetés | Stripe Checkout |
| Számlázás | Billingo API v3 |
| E-mail | Nodemailer (SMTP) |
| Biztonság | helmet (CSP, biztonsági fejlécek), saját kéréskorlátozó, bcrypt jelszó-titkosítás |
| Tesztek | Node.js `node:test` (backend unit és integrációs), mongodb-memory-server, Vitest + Testing Library (frontend unit), Cypress (E2E), axe-core (akadálymentesség) |

## Mappaszerkezet

```
Veltrix/
├── backend/
│   ├── app.js               az Express alkalmazás (útvonalak, biztonsági fejlécek, munkamenet)
│   ├── server.js            indítás: adatbázis, szerver, időzített takarítás
│   ├── models/              Mongoose modellek (Auto, Alkatresz, Rendeles, Felhasznalo, Telephely, Erdeklodes, Kupon, Ertekeles, KeszletErtesites)
│   ├── routes/              API útvonalak (/api/...)
│   ├── docs/                API dokumentáció (OpenAPI leírás a Swagger oldalhoz)
│   ├── middlewares/         bejelentkezés és jogosultság ellenőrzése
│   ├── utils/               üzleti logika (dashboard, webshop, fizetés, számlázás, e-mail, takarítás…)
│   ├── scripts/             admin létrehozása, minta-alkatrészek feltöltése
│   └── tests/               unit, integrációs, terheléses tesztek és az E2E tesztszerver
├── docs/                    felhasználói kézikönyv, architektúra és adatbázis
└── frontend/
    ├── src/
    │   ├── pages/           oldalak (az admin oldalak a pages/admin mappában)
    │   ├── components/      közös komponensek
    │   ├── context/         bejelentkezés, kosár, összehasonlítás állapota
    │   └── lib/             segédfüggvények (API hívás, formázás, szűrők…)
    ├── cypress/             E2E tesztek
    ├── stryker.config.mjs   mutációs tesztelés beállításai
    └── public/_headers      biztonsági fejlécek éles tárhelyhez (Netlify / Cloudflare Pages)
```

## Telepítés és indítás

Ami kell hozzá: **Node.js 22 vagy újabb**, egy **MongoDB** adatbázis (például ingyenes MongoDB Atlas) és egy **Cloudinary** fiók a képekhez. A Stripe, a Billingo és az SMTP nem kötelező: ezek nélkül az adott funkció egyszerűen ki van kapcsolva.

```bash
# 1. Függőségek
cd backend && npm install
cd ../frontend && npm install

# 2. Beállítások: másold le a mintát, és töltsd ki (lásd lent)
cd ../backend
cp .env.example .env

# 3. Az első admin felhasználó létrehozása
npm run admin -- admin@pelda.hu "Teljes Név" jelszo12345

# 4. (nem kötelező) kb. 275 minta tuning alkatrész feltöltése képekkel
npm run alkatreszek

# 5. Indítás – két külön terminálban
cd backend && npm run dev       # http://localhost:3600/api
cd frontend && npm run dev      # http://localhost:5173
```

> **Figyelem:** ha a csapat egy közös adatbázist használ, a `npm run alkatreszek` és az admin létrehozása mindenkinél ugyanabba az adatbázisba ír. Érdemes saját, fejlesztői adatbázissal dolgozni.

## Környezeti változók (.env)

A backend a `backend/.env` fájlt olvassa (minta: `backend/.env.example`). A `.env` fájlt **nem szabad** feltölteni a gitre, mert titkos kulcsok vannak benne.

| Változó | Kötelező | Mire jó |
| --- | --- | --- |
| `PORT` | nem (3600) | a backend portja |
| `MONGO_DB` | **igen** | MongoDB kapcsolódási cím |
| `SESSION_SECRET` | **élesben igen** | a munkamenet-sütik aláírása (hosszú, véletlen szöveg) |
| `FRONTEND_URL` | igen | a frontend címe (CORS, linkek az e-mailekben, sitemap) |
| `NODE_ENV` | nem | `production` esetén a süti csak HTTPS-en megy |
| `TRUST_PROXY` | nem | reverse proxy (pl. nginx) mögött `1` |
| `CLOUDINARY_API_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | **igen** | képfeltöltés |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | élesben igen | e-mail küldés. Ha nincs beállítva, a levelek csak a konzolra íródnak ki, **így regisztrálni sem lehet** (kell az e-mail megerősítés). |
| `ERTESITESI_EMAIL` | nem | ide mennek az új rendelések és érdeklődések (vesszővel több cím is lehet). Üresen: minden admin. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | nem | kártyás fizetés. Ha bármelyik üres, a kártyás fizetés nem választható. |
| `BANKSZAMLASZAM`, `BANKSZAMLA_KEDVEZMENYEZETT` | nem | az előre utalás adatai a visszaigazolásban |
| `BILLINGO_API_KEY`, `BILLINGO_BLOCK_ID` | nem | automatikus számlázás. Ha üres, a számlát kézzel kell kiállítani. |
| `TAKARITAS` | nem | `ki` esetén nem fut az automatikus rendelés-takarítás (lásd lent) |
| `API_DOKUMENTACIO` | nem | élesben `be` esetén elérhető a Swagger oldal (fejlesztéskor mindig elérhető) |

A frontendnek egy változója van, a `VITE_API_URL` (alapból `http://localhost:3600/api`). Ezt a `frontend/.env` fájlban lehet megadni. Ugyanitt adható meg a `VITE_FACEBOOK_APP_ID` is, ami a Messenger megosztáshoz kell, és nem kötelező.

## Hasznos parancsok

| Hol | Parancs | Mit csinál |
| --- | --- | --- |
| backend | `npm run dev` | szerver indítása, változáskor újraindul (nodemon) |
| backend | `npm start` | szerver indítása (élesben) |
| backend | `npm run admin -- email "Név" jelszo` | admin létrehozása vagy meglévő felhasználó adminná tétele |
| backend | `npm run alkatreszek` | minta-alkatrészek feltöltése; `-- --szaraz` csak ellenőriz, `-- --torles` törli őket |
| backend | `npm test` | az összes backend teszt |
| frontend | `npm run dev` | fejlesztői szerver |
| frontend | `npm run build` | éles build a `dist` mappába |
| frontend | `npm run lint` | ESLint |
| frontend | `npm test` | Vitest unit tesztek (`npm run test:figyel`: mentéskor újrafut) |
| frontend | `npm run e2e` | Cypress E2E és akadálymentességi tesztek (lásd lent) |
| backend / frontend | `npm run test:lefedettseg` | kódlefedettség mérése |
| frontend | `npm run test:mutacios` | mutációs tesztelés (Stryker, kb. 15 perc); a riport: `frontend/reports/mutacios/index.html` |
| backend | `npm run test:mutacios` | a backend üzleti logikájának mutációs tesztelése (kb. 9 perc); a riport: `backend/reports/mutacios/index.html` |
| backend | `npm run test:terheles` | terheléses teszt (autocannon, kb. 1,5 perc) |
| frontend | `npm run test:lighthouse` | Lighthouse-mérés (kb. 2 perc); a riportok: `frontend/reports/lighthouse` |

## API dokumentáció (Swagger)

A backend összes végpontja (77) böngészőben megnézhető és kipróbálható: **http://localhost:3600/api-docs** (a backend futása közben). A leírás JSON-ban is letölthető: `/api-docs/openapi.json`.

- **Kipróbálás:** egy végpontnál a „Try it out”, majd az „Execute” gomb. A védett végpontokhoz előbb a `POST /api/auth/bejelentkezes` végponttal kell belépni ugyanígy, utána a böngésző a munkamenet sütit a többi kérésnél is elküldi.
- **Vigyázat:** a kipróbált kérések valódiak, abba az adatbázisba írnak, ami a `.env`-ben be van állítva.
- Minden végpontnál látszik, milyen jogosultság kell hozzá (a `jogosultsagok.js` alapján), és milyen hibakódokat adhat.
- A leírás a `backend/docs/openapi.js` fájlban van. **Új végpontnál ezt is bővíteni kell:** az `api-dokumentacio.test.js` teszt elbukik, ha egy útvonal hiányzik belőle.
- Élesben (`NODE_ENV=production`) alapból ki van kapcsolva, az `API_DOKUMENTACIO=be` kapcsolja be.

## Tesztek

A részletes leírás és az összes teszteset: [backend/tests/tesztelesi_dokumentacio.md](backend/tests/tesztelesi_dokumentacio.md).

| Fajta | Parancs | Mit tesztel |
| --- | --- | --- |
| Unit | `cd backend && npm run test:egyseg` | függvények önmagukban (validáció, dashboard számítások, számla adatai…) |
| Integrációs | `cd backend && npm run test:integracio` | a valódi API, valódi (memóriában futó) MongoDB-vel |
| Összes backend | `cd backend && npm test` | a fenti kettő együtt |
| Frontend unit | `cd frontend && npm test` | a `src/lib` függvényei és hookjai (Vitest, jsdom) |
| E2E | `cd frontend && npm run e2e` | a teljes oldal böngészőben (Cypress), benne az akadálymentességi ellenőrzés |
| E2E felülettel | `cd frontend && npm run e2e:open` | a Cypress ablaka, a tesztek egyenként futtathatók |
| Kódlefedettség | `npm run test:lefedettseg` (backend és frontend) | a kód hány százalékát futtatják le a tesztek |
| Mutációs | `npm run test:mutacios` (backend és frontend) | a tesztek minősége: észreveszik-e a kódba tett apró hibákat (Stryker) |
| Biztonsági | a `npm test` és a `npm run e2e` része | NoSQL-injekció, XSS, más adatainak elérése, túl nagy kérések, kéréskorlátozás, fejlécek |
| Lighthouse | `cd frontend && npm run test:lighthouse` | teljesítmény, akadálymentesség, bevált gyakorlatok, SEO a böngészőben |
| Terheléses | `cd backend && npm run test:terheles` | hány kérést bír a szerver másodpercenként, mennyire lassul közben |

- **A tesztek nem nyúlnak az éles adatokhoz.** Az integrációs és az E2E tesztek is saját, memóriában futó adatbázist indítanak. A Cloudinary, a Stripe, a Billingo és az e-mail helyett kamu függvények futnak.
- **Szándékos hibák:** a `npm test` eredményében **2 szándékosan sikertelen** teszt van (`fail demo`). Ezek a tesztelési dokumentáció példái arra, hogy a teszt észreveszi az eltérést.
- **Első futtatás:** a MongoDB egyszer letöltődik (kb. 100 MB), ezért az első futtatás lassabb, és néha időtúllépéssel elbukik. Ilyenkor csak futtasd újra.
- **Akadálymentesség:** az `akadalymentesseg.cy.js` az oldal összes fő nézetét ellenőrzi az axe-core-ral (WCAG 2.1 A és AA szabályok). Bármelyik Cypress tesztben használható a `cy.akadalymentesseg()` parancs. Az ellenőrzés csökkentett mozgással fut (`cy.csokkentettMozgas()`), mert egy éppen beúszó, félig átlátszó elem kontrasztját az axe hibásnak látná.
- **Animációk:** a mikroanimációk (kosárba repülés, felpörgő számok, oldal- és fülátmenet, pattanó szív, megrázkódó hibaüzenet, növekvő diagramok, görgetésre előtűnő szekciók stb.) a `frontend/src/animaciok.css`-ben és a `frontend/src/lib/animacio.js`-ben vannak. Ha a felhasználó a gépén csökkentett mozgást kér (`prefers-reduced-motion`), egyik sem fut.
- **Windows és a frontend unit tesztek:** az `npm test` egy kis indítón keresztül fut (`vitest-inditas.js`), mert a VS Code terminálja kisbetűs meghajtóval (`c:\...`) nyitja meg a mappát, és ilyenkor a Vitest magában elbukna.
- **E2E portok:** az E2E tesztek a 3601-es (backend) és az 5174-es (frontend) portot használják, így a fejlesztői szerverek mellett is futtathatók.

## Szerepkörök és jogosultságok

A jogosultságok egy helyen vannak megadva: `backend/utils/jogosultsagok.js`. A backend minden védett útvonalon ellenőrzi őket, a frontend csak elrejti, amihez nincs jog.

| | Vásárló | Értékesítő | Admin |
| --- | :---: | :---: | :---: |
| Kedvencek, mentett keresések, rendelés | ✔ | ✔ | ✔ |
| Kereskedői felület, dashboard (bevétel nélkül) | | ✔ | ✔ |
| Hirdetések és alkatrészek szerkesztése, rendelések kezelése | | ✔ | ✔ |
| Törlés (hirdetés, alkatrész, érdeklődés) | | | ✔ |
| Pénzügyi adatok (bevétel, eladási ár) | | | ✔ |
| Telephelyek, felhasználók, kuponok kezelése, értékelések jóváhagyása | | | ✔ |

## Fizetés, számlázás, automatikus takarítás

**Kártyás fizetés (Stripe)**

A vevő a Stripe saját oldalán fizet, a kártyaadatok nem jutnak el hozzánk. A sikeres vagy lejárt fizetésről a Stripe webhookot küld a `<backend>/api/fizetes/webhook` címre. Ezekre az eseményekre kell feliratkozni:

- `checkout.session.completed`
- `checkout.session.expired`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`

Helyi teszteléshez:

```bash
stripe listen --forward-to localhost:3600/api/fizetes/webhook
```

Az ez által kiírt `whsec_...` kulcs kerül a `STRIPE_WEBHOOK_SECRET`-be. Tesztkártya: `4242 4242 4242 4242`, bármilyen jövőbeli dátummal és CVC-vel.

**Visszatérítés**

Ha az admin vagy az értékesítő lemond egy kártyával már kifizetett rendelést, a rendszer a Stripe-on automatikusan visszatéríti a teljes összeget. Ha a visszatérítés nem sikerül, a rendelés nem lesz lemondva, és hibaüzenet jelenik meg. Átutalásos rendelésnél a pénzt kézzel kell visszautalni.

**Számlázás (Billingo)**

A kifizetett rendelésről automatikusan elektronikus számla készül, és a Billingo e-mailben elküldi a vevőnek. A NAV adatszolgáltatást is a Billingo intézi. Hogy mikor készül el a számla, az a fizetési módtól függ:

- **kártyás fizetés:** a sikeres fizetéskor;
- **átutalás:** amikor az admin rögzíti, hogy megjött a pénz;
- **utánvét és helyszíni fizetés:** amikor a rendelés „Teljesítve” állapotba kerül.

Lemondott rendelés számláját a rendszer sztornózza. Ha a számla nem készül el (például hibás adószám miatt), a hiba megjelenik a rendelésnél, és ott az „Újrapróbálom” gombbal újra lehet próbálni. Beállítás:

1. **API kulcs:** a Billingóban: Beállítások › API kulcsok › Új API kulcs (olvasás + írás). Ez kerül a `BILLINGO_API_KEY`-be.
2. **Számlatömb azonosító:** a `GET https://api.billingo.hu/v3/document-blocks` kérésre (`X-API-KEY` fejléccel) visszaadott számlatömb `id`-ja kerül a `BILLINGO_BLOCK_ID`-be.
3. **Próba:** élesítés előtt érdemes egy próbarendeléssel ellenőrizni (a kuponos rendelést és a PDF letöltést is).

**Számla letöltése:** a vevő a rendelés oldalán (a visszaigazoló e-mailben kapott linkkel), a munkatárs a Rendelések fülön töltheti le a számlát PDF-ben, sztornó esetén a sztornó számlát is. A PDF-et a backend a Billingótól kéri le, nálunk nincs eltárolva. Ha a Billingo még készíti, a letöltés pár másodperc múlva újrapróbálható.

**Mentett címek:** bejelentkezve a pénztár „címeim mentése” jelölőjével (alapból be van jelölve) a telefonszám, a szállítási és a számlázási cím megmarad, a következő rendelésnél ki van töltve. A Fiókom › Profil oldalon törölhető.

**Lemondás a vevő részéről:** a vevő a rendelés oldalán (a visszaigazoló e-mailben kapott linkkel vagy belépve) maga is lemondhatja a rendelést, amíg az „fizetésre vár”, „új” vagy „összekészítés alatt” állapotú. A készlet és a kupon visszakerül, kártyás fizetésnél automatikus a visszatérítés, a bolt e-mailt kap. Ha egy kártyás rendelést fizetés előtt mondanak le, a nyitott Stripe fizetőoldal lezárul; ha mégis befut egy fizetés, a rendszer automatikusan visszatéríti.

**Csomagkövetés:** futáros rendelésnél az admin a rendeléskártyán megadja a futárszolgálatot, a csomagszámot és (ha van) a futártól kapott követési linket. A link csak `https://` lehet. A vevő a „Rendelésed úton van” levélben, vagy ha a csomagszám később kerül be, külön levélben kapja meg; a rendelés oldalán is látja. A futárcégek követési linkjét nem a rendszer állítja elő (a formátumuk nincs hivatalosan dokumentálva), ezért kell bemásolni.

**Kuponkódok**

A kuponokat az admin hozza létre a kereskedői felület Kuponok fülén. Egy kupon lehet százalékos (legfeljebb 90%) vagy fix összegű, és megadható hozzá minimális rendelési érték, érvényességi időszak és hogy hányszor használható fel. A vevő a kosárban válthatja be, egy rendeléshez egy kupon tartozik.

- A kedvezmény csak a termékek árából jön le, a szállításból és a kezelési díjból nem. Az ingyenes szállítás határát a kedvezmény utáni összeg alapján számoljuk.
- A felhasználások számát a backend rendelés leadásakor atomi művelettel növeli, így két egyszerre leadott rendelés sem lépheti túl a korlátot. Ha a rendelést lemondják, a kupon felhasználása visszajár.
- Kártyás fizetésnél a kedvezmény egyszer használható Stripe kuponként kerül a fizetési oldalra, a számlán pedig negatív tételként jelenik meg.
- Az E2E tesztadatokban van egy `TESZT10` kupon (10%).

**Értesítés, ha újra kapható**

Elfogyott terméknél a vevő megadhatja az e-mail címét. Amikor a termék újra kapható lesz (az admin feltölti a készletet, vagy egy lemondott rendelés miatt visszakerül), mindenki egy levelet kap, és a feliratkozása törlődik. Rejtett terméknél csak akkor megy ki a levél, amikor újra látható lesz. A feliratkozások 180 nap után maguktól törlődnek.

**Termékértékelések**

- Csak az írhat értékelést (1–5 csillag és szöveges vélemény), aki megvette és már átvette a terméket, vagyis van teljesített rendelése vele. A vendégként, ugyanazzal az e-mail címmel leadott rendelés is számít.
- Az értékelés az admin jóváhagyása után jelenik meg (kereskedői felület › Értékelések fül), az admin e-mailt kap az új értékelésekről. Módosítás után újra jóvá kell hagyni.
- A termék oldalán az átlag, a csillagok eloszlása és a vélemények látszanak, a kártyán az átlag. A név rövidítve jelenik meg (pl. „Kovács B.”).
- Fiók törlésekor a felhasználó értékelései is törlődnek.

**Árcsökkenés-értesítő**

Ha egy munkatárs csökkenti egy autó árát, a rendszer megjegyzi a korábbi árat, és 30 napig „Árcsökkenés” címkével és áthúzott régi árral mutatja az autót. Azok a vevők, akiknek az autó a kedvencei között van, e-mailt kapnak. Az értesítést a Fiók › Kedvencek fülön lehet kikapcsolni. Rejtett vagy eladott autónál nem megy ki e-mail, áremeléskor pedig a címke eltűnik.

**Automatikus takarítás**

A backend 10 percenként lemondja azokat a rendeléseket, amelyek miatt a készlet feleslegesen lenne lefoglalva:

- **Lejárt átutalás:** átutalásos rendelésnél, ha 8 napon belül nem érkezik meg a pénz. A vevő erről e-mailt kap.
- **Beragadt kártyás rendelés:** ha a Stripe „lejárt” visszajelzése elveszett. Ilyenkor a rendszer megkérdezi a Stripe-ot. Ha közben mégis kifizették, rögzíti a fizetést, és elkészíti a számlát.

Ha több fejlesztő ugyanazt az adatbázist használja, elég, ha csak egy gépen fut a takarítás. A többieknek `TAKARITAS=ki` kell a `.env`-be.

## Élesítés

- `NODE_ENV=production`, hosszú véletlen `SESSION_SECRET`, HTTPS.
- Reverse proxy mögött `TRUST_PROXY=1`, különben a kéréskorlátozó minden látogatót egy IP-nek lát.
- A frontend `npm run build` után a `frontend/dist` mappa tölthető fel. A `robots.txt`, a `sitemap.xml` és a `/megosztas/...` címeket a backendhez kell továbbítani.
- A biztonsági fejléceket Netlify-on és Cloudflare Pages-en a `frontend/public/_headers` adja. Más tárhelyen ugyanezeket a szerver beállításaiban kell megadni.
- A jogi oldalakon (`frontend/src/lib/ceg.js`, ÁSZF) **mintaadatok** vannak, ezeket élesítés előtt le kell cserélni a valódi cégadatokra.
