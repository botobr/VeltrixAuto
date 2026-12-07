# Architektúra és adatbázis

Ez a dokumentum a Veltrix Autók felépítését mutatja be: milyen részekből áll a rendszer, hogyan kapcsolódnak egymáshoz, és milyen adatokat tárol az adatbázis. Az ábrák [Mermaid](https://mermaid.js.org/) formátumban vannak, a GitHub és a VS Code (Markdown Preview Mermaid Support bővítmény) is megjeleníti őket.

## Tartalom

1. [A rendszer részei](#1-a-rendszer-részei)
2. [A backend rétegei](#2-a-backend-rétegei)
3. [Egy kérés útja](#3-egy-kérés-útja)
4. [Rendelés kártyás fizetéssel](#4-rendelés-kártyás-fizetéssel)
5. [Adatbázis (ER-diagram)](#5-adatbázis-er-diagram)
6. [A gyűjtemények röviden](#6-a-gyűjtemények-röviden)

## 1. A rendszer részei

```mermaid
flowchart LR
    subgraph Kliens["Böngésző"]
        SPA["React 19 alkalmazás<br/>(Vite build)"]
    end

    subgraph Szerver["Backend (Node.js, Express 5)"]
        API["REST API<br/>/api/..."]
        DOKS["Swagger UI<br/>/api-docs"]
        SEO["robots.txt, sitemap.xml,<br/>megosztó oldalak"]
        TAKARITAS["Időzített takarítás<br/>(10 percenként)"]
    end

    DB[("MongoDB<br/>(Mongoose 9)")]
    CLOUD["Cloudinary<br/>képtárolás"]
    STRIPE["Stripe<br/>kártyás fizetés"]
    BILLINGO["Billingo<br/>e-számla"]
    SMTP["SMTP<br/>e-mail küldés"]

    SPA -- "JSON + munkamenet süti" --> API
    API --> DB
    TAKARITAS --> DB
    API -- "képfeltöltés" --> CLOUD
    SPA -- "képek (CDN)" --> CLOUD
    API -- "fizetési munkamenet,<br/>visszatérítés" --> STRIPE
    STRIPE -- "webhook (aláírt)" --> API
    SPA -- "átirányítás fizetéshez" --> STRIPE
    API -- "számla, sztornó, PDF" --> BILLINGO
    API -- "értesítések" --> SMTP
```

| Rész | Technológia | Feladata |
| --- | --- | --- |
| Frontend | React 19, React Router 7, Vite | a weboldal: kínálat, webshop, fiók, kereskedői felület |
| Backend | Node.js 22+, Express 5 | REST API, jogosultság-ellenőrzés, üzleti logika |
| Adatbázis | MongoDB, Mongoose 9 | autók, termékek, rendelések, felhasználók stb. |
| Munkamenet | express-session + connect-mongo | a bejelentkezés sütiben (httpOnly, 8 óra), a munkamenet az adatbázisban |
| Képek | Cloudinary | feltöltés, tárolás, méretezett képek CDN-ről |
| Fizetés | Stripe Checkout | kártyás fizetés a Stripe oldalán, webhook a visszajelzéshez |
| Számlázás | Billingo API v3 | e-számla, sztornó, PDF letöltés |
| E-mail | Nodemailer (SMTP) | visszaigazolások, értesítések |

A frontend és a backend külön szerveren (porton) fut. A böngésző a backendet közvetlenül hívja (CORS, sütivel), ezért a backend csak a `FRONTEND_URL` címről enged kérést.

## 2. A backend rétegei

```mermaid
flowchart TB
    KERES["HTTP kérés"] --> APP
    subgraph APP["app.js"]
        HELMET["helmet<br/>biztonsági fejlécek, CSP"] --> CORS["cors"] --> SESSION["express-session"]
    end
    SESSION --> ROUTES["routes/<br/>útvonalak (12 fájl)"]
    ROUTES --> MW["middlewares/<br/>bejelentkezés, jogosultság"]
    ROUTES --> LIMIT["utils/rateLimit.js<br/>kéréskorlátozás"]
    ROUTES --> UTILS["utils/<br/>üzleti logika"]
    UTILS --> MODELS["models/<br/>Mongoose modellek"]
    ROUTES --> MODELS
    MODELS --> DB[("MongoDB")]
    UTILS --> KULSO["külső szolgáltatások<br/>(fizetes.js, szamlazas.js,<br/>cloudinary.js, email.js)"]
    ROUTES --> HIBA["hibakezelő<br/>(egységes JSON hiba)"]
```

- **routes/**: az útvonalak (pl. `rendelesRoutes.js`, `ertekelesRoutes.js`). Itt csak az ellenőrzés és a válasz összeállítása van.
- **middlewares/authMiddleware.js**: `bejelentkezesSzukseges` és `jogSzukseges('jog')`. A felhasználót minden kérésnél az adatbázisból olvassa, így egy lefokozás azonnal érvényes.
- **utils/jogosultsagok.js**: az összes jog egy helyen (melyik szerepkör mit csinálhat).
- **utils/**: az üzleti logika, pl. a rendelés összegének kiszámolása (`webshop.js`), a kuponok (`kuponok.js`), a számlázás (`szamlazas.js`), a takarítás (`takaritas.js`).
- **Külső szolgáltatások**: mindegyik külön fájlban van, így a tesztek kamu függvényre cserélhetik őket.
- **docs/openapi.js**: az API leírása a Swagger oldalhoz.

## 3. Egy kérés útja

Példa: egy értékesítő módosít egy hirdetést (`PUT /api/autok/:id`).

```mermaid
sequenceDiagram
    autonumber
    participant B as Böngésző
    participant A as Express (app.js)
    participant J as jogSzukseges('hirdetesSzerkesztes')
    participant R as autoRoutes.js
    participant D as MongoDB

    B->>A: PUT /api/autok/:id (süti + JSON)
    A->>A: helmet, CORS, munkamenet betöltése
    A->>J: jogosultság ellenőrzése
    J->>D: felhasználó szerepköre (friss adat)
    alt nincs joga
        J-->>B: 403 „Nincs jogosultságod…”
    else van joga
        J->>R: tovább
        R->>R: adatok ellenőrzése (autoMezok.js)
        R->>D: mentés
        R-->>B: 200 + a mentett hirdetés
        R--)R: ha az ár csökkent: e-mail a kedvencnek jelölőknek (háttérben)
    end
```

## 4. Rendelés kártyás fizetéssel

```mermaid
sequenceDiagram
    autonumber
    participant V as Vevő (böngésző)
    participant API as Backend
    participant D as MongoDB
    participant S as Stripe
    participant BI as Billingo

    V->>API: POST /api/rendelesek (kosár, adatok, kupon)
    API->>D: készlet foglalása tételenként (atomi: csak ha van elég)
    API->>D: kupon felhasználása (atomi: csak a korlátig)
    API->>D: rendelés mentése („fizetésre vár”)
    API->>S: fizetési munkamenet (összeg, kupon)
    API-->>V: fizetési link
    V->>S: fizetés a Stripe oldalán
    S->>API: webhook: checkout.session.completed (aláírva)
    API->>D: fizetve, státusz: „új”
    API->>BI: számla kiállítása
    API--)V: e-mail: visszaigazolás
    Note over API,D: Ha a fizetés lejár, a rendelés lemondódik,<br/>a készlet és a kupon visszakerül (webhook vagy a takarítás).
```

## 5. Adatbázis (ER-diagram)

A MongoDB dokumentumokat tárol, de a gyűjtemények között hivatkozások (ObjectId) vannak. Az ábrán a fontosabb mezők szerepelnek; a beágyazott részek (pl. a rendelés tételei) külön dobozban vannak, de a szülő dokumentumon belül tárolódnak.

```mermaid
erDiagram
    USER {
        ObjectId _id PK
        string nev
        string email UK
        string jelszo "bcrypt lenyomat"
        string statusz "felhasznalo, ertekesito, admin"
        boolean emailHitelesitve
        boolean arErtesites
        ObjectId[] kedvencek FK "-> AUTO"
        object mentettCim "telefon, szállítási és számlázási cím (ha kéri)"
    }
    MENTETT_KERESES {
        string nev
        Map parameterek
        boolean ertesites
        Date utolsoMegtekintes
    }
    AUTO {
        ObjectId _id PK
        string marka
        string modell
        number evjarat
        number vetel_ar
        number korabbiAr "árcsökkenés előtti ár"
        string statusz "elerheto, foglalt, elkelt"
        boolean lathato
        Date lejarat
        ObjectId telephely FK
        number megtekintesek
    }
    TELEPHELY {
        ObjectId _id PK
        string nev
        string varos
        string cim
        string megye
    }
    ERDEKLODES {
        ObjectId _id PK
        ObjectId auto FK
        ObjectId felhasznalo FK "ha be volt jelentkezve"
        string nev
        string email
        string uzenet
        string statusz "uj, folyamatban, lezart"
    }
    ALKATRESZ {
        ObjectId _id PK
        string nev
        string cikkszam UK
        string kategoria
        number ar
        number akciosAr
        number keszlet
        boolean univerzalis
        number ertekelesAtlag
        number ertekelesSzam
    }
    KOMPATIBILITAS {
        string marka
        string modell
        number evjaratTol
        number evjaratIg
    }
    RENDELES {
        ObjectId _id PK
        string rendelesSzam UK "VX-2026-00001"
        string hozzaferesKulcs "titkos, a vevő linkjéhez"
        ObjectId felhasznalo FK "ha be volt jelentkezve"
        string statusz
        object vevo "név, e-mail, telefon"
        object szallitas "mód, cím, telephely, csomagkövetés"
        object osszegek "termékek, kedvezmény, szállítás, végösszeg"
        object fizetes "mód, státusz, Stripe azonosító"
        object kupon "kod"
        object szamla "Billingo azonosító, szám, sztornó"
    }
    TETEL {
        ObjectId alkatresz FK
        string nev "a rendeléskori adat"
        number egysegar
        number mennyiseg
    }
    KUPON {
        ObjectId _id PK
        string kod UK
        string tipus "szazalek, osszeg"
        number ertek
        number minRendeles
        number maxFelhasznalas
        number felhasznalva
        boolean aktiv
    }
    ERTEKELES {
        ObjectId _id PK
        ObjectId alkatresz FK
        ObjectId felhasznalo FK
        number csillag "1-5"
        string szoveg
        string statusz "fuggo, jovahagyva, elutasitva"
    }
    KESZLETERTESITES {
        ObjectId _id PK
        ObjectId alkatresz FK
        string email
        Date createdAt "180 nap után törlődik"
    }

    USER ||--o{ MENTETT_KERESES : "beágyazva"
    USER }o--o{ AUTO : "kedvencek"
    AUTO }o--o| TELEPHELY : "itt áll"
    ERDEKLODES }o--|| AUTO : "erről szól"
    ERDEKLODES }o--o| USER : "küldte"
    ALKATRESZ ||--o{ KOMPATIBILITAS : "beágyazva"
    RENDELES }o--o| USER : "leadta"
    RENDELES }o--o| TELEPHELY : "személyes átvétel"
    RENDELES ||--|{ TETEL : "beágyazva"
    TETEL }o--|| ALKATRESZ : "termék"
    RENDELES }o--o| KUPON : "kupon.kod"
    ERTEKELES }o--|| ALKATRESZ : "termékről"
    ERTEKELES }o--|| USER : "írta"
    KESZLETERTESITES }o--|| ALKATRESZ : "erre vár"
```

**Miért van, ami beágyazva van?**

- A rendelés tételeibe a termék neve és ára is bekerül a rendelés pillanatában. Így ha később változik az ár, vagy törlik a terméket, a régi rendelés és a számla nem változik.
- A mentett keresések és a kompatibilitási sorok csak a szülővel együtt értelmesek, ezért nincs külön gyűjteményük.

## 6. A gyűjtemények röviden

| Gyűjtemény | Mit tárol | Fontos szabályok, indexek |
| --- | --- | --- |
| `users` | felhasználók, kedvencek, mentett keresések | egyedi e-mail; a jelszó bcrypt lenyomat; a tokenek csak lenyomatként, `select: false` |
| `autos` | hirdetések képekkel | index a státuszra; a nyilvános lista csak a látható és nem lejárt hirdetéseket mutatja |
| `telephelies` | telephelyek nyitvatartással | – |
| `erdeklodes` | érdeklődések | index az autóra és a státuszra |
| `alkatreszs` | webshop termékek | egyedi cikkszám; index a kategóriára, az árra és a kompatibilis márkára |
| `rendeles` | rendelések | egyedi rendelésszám (a `szamlalos` gyűjtemény adja sorban); a hozzáférési kulcs `select: false` |
| `kupons` | kuponok | egyedi kód; a felhasználás számlálása atomi művelettel |
| `ertekeles` | termékértékelések | egy vevő egy termékre egyet (egyedi index: termék + felhasználó) |
| `keszletertesites` | „értesíts, ha újra kapható” feliratkozások | egyedi (termék + e-mail); TTL index: 180 nap után törlődik |
| `sessions` | munkamenetek | a connect-mongo kezeli, lejáratkor törlődik |

A gyűjteményneveket a Mongoose a modell nevéből képzi angol többes számmal (pl. `auto` → `autos`, `telephely` → `telephelies`), ezért néhány furcsán néz ki. A rendelésszámokat a `szamlalos` gyűjtemény számlálója adja.

**Adatbiztonság röviden:**

- A jelszó és a tokenek csak lenyomatként tárolódnak.
- A belső adatok (pl. a vételár, a belső megjegyzés, a Stripe azonosító) csak a jogosult munkatársnak kerülnek a válaszba.
- A készlet foglalása és a kupon felhasználása atomi adatbázis-művelet, így egyszerre leadott rendelések sem okoznak túladást.
