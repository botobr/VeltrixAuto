// Az API leírása OpenAPI 3 formátumban. Ebből készül a /api-docs oldal (Swagger UI).
// Ha új végpontot írsz, ide is vedd fel! Az api-dokumentacio.test.js ellenőrzi,
// hogy minden útvonal benne van-e.
const { JOGOK } = require('../utils/jogosultsagok');
const { KATEGORIAK, RENDELES_STATUSZOK, SZALLITASI_MODOK, FIZETESI_MODOK } = require('../utils/webshop');
const { FUTAROK } = require('../utils/rendelesek');

// ---------- Segédfüggvények, hogy ne kelljen mindent sokszor leírni ----------

const hivatkozas = (nev) => ({ $ref: '#/components/schemas/' + nev });

const jsonTartalom = (schema, pelda) => {
    const tartalom = { schema: schema };
    if (pelda !== undefined) {
        tartalom.example = pelda;
    }
    return { 'application/json': tartalom };
};

const torzs = (schema, pelda) => ({ required: true, content: jsonTartalom(schema, pelda) });

const objektum = (mezok, kotelezok = []) => {
    const schema = { type: 'object', properties: mezok };
    if (kotelezok.length > 0) {
        schema.required = kotelezok;
    }
    return schema;
};

const szoveg = (leiras, pelda) => ({ type: 'string', description: leiras, example: pelda });
const szam = (leiras, pelda) => ({ type: 'number', description: leiras, example: pelda });
const egesz = (leiras, pelda) => ({ type: 'integer', description: leiras, example: pelda });
const logikai = (leiras, pelda) => ({ type: 'boolean', description: leiras, example: pelda });
const felsorolas = (ertekek, leiras) => ({ type: 'string', enum: ertekek, description: leiras });

const utvonalParameter = (nev, leiras) => ({ name: nev, in: 'path', required: true, description: leiras, schema: { type: 'string' } });
const lekerdezes = (nev, leiras, schema = { type: 'string' }) => ({ name: nev, in: 'query', required: false, description: leiras, schema: schema });

const ID = (mi) => utvonalParameter('id', mi + ' azonosítója (MongoDB ObjectId)');

const HIBA_LEIRASOK = {
    400: 'Hibás adatok (a hibaüzenet magyarul a „hiba” mezőben)',
    401: 'Bejelentkezés szükséges',
    403: 'Nincs jogosultság',
    404: 'Nem található',
    409: 'Ütközés (pl. már létezik, vagy közben megváltozott)',
    429: 'Túl sok kérés, később lehet újra próbálni',
    502: 'Egy külső szolgáltatás (Stripe, Billingo) hibát adott',
    503: 'A szolgáltatás átmenetileg nem érhető el',
};

// Egy végpont leírása.
// - jog: a szükséges jogosultság neve (utils/jogosultsagok.js), vagy 'bejelentkezes'
// - hibak: a lehetséges hibakódok, pl. [400, 404]
const vegpont = ({ cimke, osszefoglalo, leiras = '', jog = null, parameterek = [], keresTorzs = null, valasz = 'Sikeres', valaszKod = 200, hibak = [] }) => {
    const muvelet = {
        tags: [cimke],
        summary: osszefoglalo,
        description: leiras,
        parameters: parameterek,
        responses: {},
    };

    if (keresTorzs) {
        muvelet.requestBody = keresTorzs;
    }

    if (jog) {
        muvelet.security = [{ munkamenet: [] }];
        let jogSzoveg = 'Bejelentkezés szükséges.';
        if (jog !== 'bejelentkezes') {
            jogSzoveg = 'Szükséges jog: `' + jog + '` (' + JOGOK[jog].join(', ') + ').';
        }
        muvelet.description = (jogSzoveg + ' ' + leiras).trim();
        if (!hibak.includes(401)) {
            hibak = [...hibak, 401];
        }
        if (jog !== 'bejelentkezes' && !hibak.includes(403)) {
            hibak = [...hibak, 403];
        }
    }

    muvelet.responses[valaszKod] = { description: valasz, content: jsonTartalom({ type: 'object' }) };
    for (const kod of hibak) {
        muvelet.responses[kod] = { description: HIBA_LEIRASOK[kod], content: jsonTartalom(hivatkozas('Hiba')) };
    }
    return muvelet;
};

// ---------- Sémák (a kérések törzse) ----------

const CIM = objektum({
    nev: szoveg('Név (számlázási címnél kötelező)', 'Kovács Bence'),
    adoszam: szoveg('Adószám (cégnek)', '12345678-1-12'),
    iranyitoszam: szoveg('Irányítószám', '1117'),
    varos: szoveg('Város', 'Budapest'),
    cim: szoveg('Utca, házszám', 'Fő utca 8.'),
}, ['iranyitoszam', 'varos', 'cim']);

const TETELEK = {
    type: 'array',
    description: 'A kosár tételei',
    items: objektum({ id: szoveg('A termék azonosítója'), mennyiseg: egesz('Darabszám (1–99)', 1) }, ['id', 'mennyiseg']),
};

const semak = {
    Hiba: objektum({
        hiba: szoveg('Az első hibaüzenet', 'Adj meg egy érvényes e-mail címet.'),
        hibak: { type: 'array', items: { type: 'string' }, description: 'Az összes hibaüzenet (ha több van)' },
    }),
    Bejelentkezes: objektum({ email: szoveg('E-mail cím', 'vasarlo@teszt.hu'), jelszo: szoveg('Jelszó', 'Teszt1234') }, ['email', 'jelszo']),
    Regisztracio: objektum({
        nev: szoveg('Teljes név', 'Kiss Anna'),
        email: szoveg('E-mail cím', 'anna@pelda.hu'),
        jelszo: szoveg('Jelszó (legalább 8 karakter)', 'titkos-jelszo-1'),
        adatkezeles: logikai('Elfogadta az adatkezelési tájékoztatót', true),
        weboldal: szoveg('Rejtett spamcsapda mező, üresen kell hagyni', ''),
    }, ['nev', 'email', 'jelszo', 'adatkezeles']),
    AutoUrlap: objektum({
        marka: szoveg('Márka', 'Toyota'),
        modell: szoveg('Modell', 'Corolla'),
        evjarat: egesz('Évjárat', 2021),
        vetel_ar: egesz('Ár (Ft)', 8990000),
        kmora_allas: egesz('Kilométeróra-állás', 45000),
        uzemanyag: szoveg('Üzemanyag', 'Hibrid'),
        kivitel: szoveg('Kivitel', 'Kombi'),
        szin: szoveg('Szín', 'Fehér'),
        teljesitmeny: egesz('Teljesítmény (LE)', 140),
        hengerur_tartalom: egesz('Hengerűrtartalom (cm³)', 1798),
        szarmazasi_hely: szoveg('Származási hely', 'Magyarország'),
        telephely: szoveg('Telephely azonosítója'),
        kepek: { type: 'array', description: 'A /kepek végponttal feltöltött képek', items: objektum({ url: szoveg('Kép címe'), publicId: szoveg('Cloudinary azonosító'), tipus: szoveg('Kép típusa', 'kulso') }) },
    }, ['marka', 'modell', 'evjarat', 'vetel_ar', 'kepek']),
    AlkatreszUrlap: objektum({
        nev: szoveg('Termék neve', 'V3 állítható futómű'),
        cikkszam: szoveg('Cikkszám (egyedi)', 'KW-1001'),
        gyarto: szoveg('Gyártó', 'KW'),
        kategoria: felsorolas(Object.keys(KATEGORIAK), 'Kategória'),
        ar: egesz('Ár (Ft)', 400000),
        akciosAr: egesz('Akciós ár (Ft), vagy null'),
        keszlet: egesz('Készlet (db)', 5),
        rovidLeiras: szoveg('Rövid leírás'),
        leiras: szoveg('Leírás'),
        univerzalis: logikai('Minden autóhoz jó', false),
        kompatibilitas: { type: 'array', items: objektum({ marka: szoveg('Márka', 'BMW'), modell: szoveg('Modell (üres: a márka összes modellje)', '3-as sorozat'), evjaratTol: egesz('Évjárattól', 2012), evjaratIg: egesz('Évjáratig', 2019) }) },
        parameterek: { type: 'array', items: objektum({ nev: szoveg('Paraméter', 'Ültetés'), ertek: szoveg('Érték', '20–50 mm') }) },
        kepek: { type: 'array', items: objektum({ url: szoveg('Kép címe'), publicId: szoveg('Cloudinary azonosító') }) },
        lathato: logikai('Megjelenik-e a webshopban', true),
        kiemelt: logikai('Kiemelt termék', false),
    }, ['nev', 'cikkszam', 'gyarto', 'kategoria', 'ar', 'keszlet', 'kepek']),
    Kosar: objektum({
        tetelek: TETELEK,
        szallitasiMod: felsorolas(Object.keys(SZALLITASI_MODOK), 'Szállítási mód'),
        fizetesiMod: felsorolas(Object.keys(FIZETESI_MODOK), 'Fizetési mód'),
        kuponKod: szoveg('Kuponkód (nem kötelező)', 'TESZT10'),
    }, ['tetelek']),
    Rendeles: objektum({
        tetelek: TETELEK,
        vevo: objektum({ nev: szoveg('Név', 'Kovács Bence'), email: szoveg('E-mail', 'bence@pelda.hu'), telefon: szoveg('Telefon', '+36 30 555 1234') }, ['nev', 'email', 'telefon']),
        szallitasiMod: felsorolas(Object.keys(SZALLITASI_MODOK), 'Szállítási mód'),
        fizetesiMod: felsorolas(Object.keys(FIZETESI_MODOK), 'Fizetési mód'),
        szallitasiCim: CIM,
        telephely: szoveg('Személyes átvételnél a telephely azonosítója'),
        szamlazasiCim: CIM,
        kuponKod: szoveg('Kuponkód (nem kötelező)'),
        megjegyzes: szoveg('Megjegyzés a rendeléshez'),
        aszf: logikai('Elfogadta az ÁSZF-et (kötelező)', true),
        cimMentese: logikai('Bejelentkezve: a telefonszám és a címek mentése a következő rendeléshez', true),
    }, ['tetelek', 'vevo', 'szallitasiMod', 'fizetesiMod', 'szamlazasiCim', 'aszf']),
    Ertekeles: objektum({
        csillag: egesz('Csillagok száma (1–5)', 5),
        szoveg: szoveg('Vélemény (10–1000 karakter)', 'Pontosan illett, könnyű volt beszerelni.'),
    }, ['csillag', 'szoveg']),
    Kupon: objektum({
        kod: szoveg('Kód (3–30 karakter: betű, szám, _ és -)', 'TAVASZ10'),
        leiras: szoveg('Leírás, a vevő is látja', 'Tavaszi akció'),
        tipus: felsorolas(['szazalek', 'osszeg'], 'Százalékos vagy fix összegű'),
        ertek: egesz('Kedvezmény (% vagy Ft)', 10),
        minRendeles: egesz('Minimális rendelési érték (Ft)', 0),
        maxFelhasznalas: egesz('Hányszor használható (null: korlátlan)'),
        ervenyesTol: szoveg('Érvényesség kezdete (ÉÉÉÉ-HH-NN)'),
        ervenyesIg: szoveg('Érvényesség vége (ÉÉÉÉ-HH-NN)'),
    }, ['kod', 'tipus', 'ertek']),
    Telephely: objektum({
        nev: szoveg('Név', 'Veltrix Budaörs'),
        iranyitoszam: szoveg('Irányítószám', '2040'),
        varos: szoveg('Város', 'Budaörs'),
        cim: szoveg('Cím', 'Szabadság út 1.'),
        megye: szoveg('Megye', 'Pest'),
        telefon: szoveg('Telefon', '+36 1 234 5678'),
        email: szoveg('E-mail'),
        szelesseg: szam('Földrajzi szélesség', 47.4613),
        hosszusag: szam('Földrajzi hosszúság', 18.9583),
        nyitvatartas: { type: 'array', items: objektum({ nap: egesz('Nap (0–6)'), zarva: logikai('Zárva'), nyitas: szoveg('Nyitás', '09:00'), zaras: szoveg('Zárás', '17:00') }) },
    }, ['nev', 'varos', 'cim', 'megye']),
    Felhasznalo: objektum({
        nev: szoveg('Név', 'Értékesítő Ede'),
        email: szoveg('E-mail', 'ede@veltrix.hu'),
        jelszo: szoveg('Jelszó (legalább 8 karakter)'),
        statusz: felsorolas(['felhasznalo', 'ertekesito', 'admin'], 'Szerepkör'),
    }, ['nev', 'email', 'statusz']),
};

// ---------- Végpontok ----------

const cimkek = [
    { name: 'Rendszer', description: 'Állapot és a Stripe visszajelzése' },
    { name: 'Bejelentkezés és fiók', description: 'Regisztráció, belépés, profil (munkamenet sütivel)' },
    { name: 'Fiók', description: 'Kedvencek, mentett keresések, beállítások' },
    { name: 'Autók', description: 'Használtautó-hirdetések' },
    { name: 'Érdeklődések', description: 'Érdeklődés egy autóról' },
    { name: 'Telephelyek' },
    { name: 'Webshop – termékek', description: 'Tuning alkatrészek' },
    { name: 'Webshop – kosár és rendelés' },
    { name: 'Értékelések', description: 'Termékértékelések (vásárlás után, admin jóváhagyással)' },
    { name: 'Kuponok' },
    { name: 'Admin', description: 'Kereskedői felület' },
    { name: 'Felhasználók', description: 'Felhasználók kezelése (admin)' },
];

const p = {};

// Rendszer
p['/api/health'] = { get: vegpont({ cimke: 'Rendszer', osszefoglalo: 'A szerver állapota', valasz: '{ status: "ok" }' }) };
p['/api/fizetes/webhook'] = {
    post: vegpont({
        cimke: 'Rendszer', osszefoglalo: 'Stripe webhook',
        leiras: 'Ezt a Stripe hívja (checkout.session.* események). A kérésnek a Stripe aláírásával (Stripe-Signature fejléc) kell érkeznie, ezért innen nem próbálható ki.',
        hibak: [400],
    }),
};

// Bejelentkezés
const AUTH = 'Bejelentkezés és fiók';
p['/api/auth/bejelentkezes'] = {
    post: vegpont({
        cimke: AUTH, osszefoglalo: 'Bejelentkezés',
        leiras: 'Sikeres belépés után a szerver munkamenet sütit (connect.sid) küld, a böngésző ezt küldi vissza a többi kérésnél. Itt kipróbálva a Swagger oldalon is bejelentkezel.',
        keresTorzs: torzs(hivatkozas('Bejelentkezes')), hibak: [400, 401, 403, 429],
    }),
};
p['/api/auth/regisztracio'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'Regisztráció', leiras: 'Megerősítő e-mailt küld; belépni csak a megerősítés után lehet.', keresTorzs: torzs(hivatkozas('Regisztracio')), valaszKod: 201, hibak: [400, 409, 429] }) };
p['/api/auth/email-megerosites'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'E-mail cím megerősítése', keresTorzs: torzs(objektum({ token: szoveg('A levélben kapott kód') }, ['token'])), hibak: [400] }) };
p['/api/auth/megerosites-ujrakuldese'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'Megerősítő levél újraküldése', leiras: 'Nem árulja el, hogy létezik-e a cím.', keresTorzs: torzs(objektum({ email: szoveg('E-mail cím') }, ['email'])), hibak: [400, 429] }) };
p['/api/auth/elfelejtett-jelszo'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'Jelszó-visszaállító levél kérése', leiras: 'Nem árulja el, hogy létezik-e a cím.', keresTorzs: torzs(objektum({ email: szoveg('E-mail cím') }, ['email'])), hibak: [400, 429] }) };
p['/api/auth/jelszo-visszaallitas'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'Új jelszó beállítása a levélben kapott kóddal', keresTorzs: torzs(objektum({ token: szoveg('Kód'), jelszo: szoveg('Új jelszó') }, ['token', 'jelszo'])), hibak: [400] }) };
p['/api/auth/munkamenet'] = { get: vegpont({ cimke: AUTH, osszefoglalo: 'Ki van bejelentkezve? (vendégnek felhasznalo: null)', leiras: 'Az oldal betöltésekor a frontend ezt hívja. Mindig 200-at ad, hogy a böngésző konzoljában ne jelenjen meg hiba.' }) };
p['/api/auth/profil'] = {
    get: vegpont({ cimke: AUTH, osszefoglalo: 'A bejelentkezett felhasználó adatai és jogai', jog: 'bejelentkezes' }),
    put: vegpont({
        cimke: AUTH, osszefoglalo: 'Profil módosítása', jog: 'bejelentkezes',
        leiras: 'Jelszó- vagy e-mail-cím-változtatáshoz a jelenlegi jelszó is kell.',
        keresTorzs: torzs(objektum({ nev: szoveg('Név'), email: szoveg('E-mail'), jelenlegiJelszo: szoveg('Jelenlegi jelszó'), ujJelszo: szoveg('Új jelszó') }, ['nev', 'email'])),
        hibak: [400, 403, 409],
    }),
    delete: vegpont({ cimke: AUTH, osszefoglalo: 'Saját fiók törlése', jog: 'bejelentkezes', leiras: 'A termékértékelései is törlődnek.', keresTorzs: torzs(objektum({ jelszo: szoveg('Jelszó') }, ['jelszo'])), hibak: [403, 409] }),
};
p['/api/auth/kijelentkezes'] = { post: vegpont({ cimke: AUTH, osszefoglalo: 'Kijelentkezés', jog: 'bejelentkezes' }) };

// Fiók
p['/api/fiok/kedvencek'] = { get: vegpont({ cimke: 'Fiók', osszefoglalo: 'Kedvenc autók', jog: 'bejelentkezes' }) };
p['/api/fiok/kedvencek/{id}'] = {
    post: vegpont({ cimke: 'Fiók', osszefoglalo: 'Autó hozzáadása a kedvencekhez', jog: 'bejelentkezes', parameterek: [ID('Az autó')], hibak: [404, 409] }),
    delete: vegpont({ cimke: 'Fiók', osszefoglalo: 'Autó eltávolítása a kedvencek közül', jog: 'bejelentkezes', parameterek: [ID('Az autó')] }),
};
p['/api/fiok/keresesek'] = {
    get: vegpont({ cimke: 'Fiók', osszefoglalo: 'Mentett keresések', jog: 'bejelentkezes' }),
    post: vegpont({
        cimke: 'Fiók', osszefoglalo: 'Keresés mentése', jog: 'bejelentkezes', valaszKod: 201,
        keresTorzs: torzs(objektum({ nev: szoveg('Név', 'Olcsó BMW'), parameterek: { type: 'object', description: 'A kínálat szűrői, pl. { "marka": "BMW", "maxAr": "3000000" }' }, ertesites: logikai('E-mail új találatkor', true) })),
        hibak: [400, 409],
    }),
};
p['/api/fiok/keresesek/{id}'] = {
    patch: vegpont({ cimke: 'Fiók', osszefoglalo: 'Mentett keresés módosítása', jog: 'bejelentkezes', parameterek: [ID('A keresés')], keresTorzs: torzs(objektum({ nev: szoveg('Név'), ertesites: logikai('E-mail értesítés'), megtekintve: logikai('Az új találatok megnézve') })), hibak: [404] }),
    delete: vegpont({ cimke: 'Fiók', osszefoglalo: 'Mentett keresés törlése', jog: 'bejelentkezes', parameterek: [ID('A keresés')], hibak: [404] }),
};
p['/api/fiok/beallitasok'] = { patch: vegpont({ cimke: 'Fiók', osszefoglalo: 'Árcsökkenés-értesítő be- vagy kikapcsolása', jog: 'bejelentkezes', keresTorzs: torzs(objektum({ arErtesites: logikai('E-mail, ha egy kedvenc autó ára csökken', false) }, ['arErtesites'])), hibak: [400] }) };
p['/api/fiok/cim'] = { delete: vegpont({ cimke: 'Fiók', osszefoglalo: 'A pénztárban mentett telefonszám és címek törlése', jog: 'bejelentkezes' }) };
p['/api/fiok/rendelesek'] = { get: vegpont({ cimke: 'Fiók', osszefoglalo: 'Saját webshop rendelések', jog: 'bejelentkezes' }) };

// Autók
p['/api/autok'] = {
    get: vegpont({
        cimke: 'Autók', osszefoglalo: 'Autók listája szűréssel és lapozással',
        parameterek: [
            lekerdezes('q', 'Szabadszavas keresés'), lekerdezes('marka', 'Márka (vesszővel több is)'), lekerdezes('modell', 'Modell'),
            lekerdezes('minAr', 'Minimum ár'), lekerdezes('maxAr', 'Maximum ár'), lekerdezes('evjaratTol', 'Évjárattól'), lekerdezes('evjaratIg', 'Évjáratig'),
            lekerdezes('uzemanyag', 'Üzemanyag (vesszővel több is)'), lekerdezes('valto', 'Váltó'), lekerdezes('kivitel', 'Kivitel'),
            lekerdezes('rendezes', 'Rendezés, pl. arNovekvo, arCsokkeno, ujElol'), lekerdezes('oldal', 'Oldalszám', { type: 'integer' }), lekerdezes('limit', 'Találat oldalanként (max 50)', { type: 'integer' }),
        ],
    }),
    post: vegpont({ cimke: 'Autók', osszefoglalo: 'Új hirdetés', jog: 'hirdetesSzerkesztes', keresTorzs: torzs(hivatkozas('AutoUrlap')), valaszKod: 201, hibak: [400] }),
};
p['/api/autok/szurok'] = { get: vegpont({ cimke: 'Autók', osszefoglalo: 'A szűrőpanel adatai (márkák, modellek, tartományok)' }) };
p['/api/autok/{id}'] = {
    get: vegpont({ cimke: 'Autók', osszefoglalo: 'Egy autó adatlapja', parameterek: [utvonalParameter('id', 'Az autó azonosítója vagy slugja')], hibak: [404] }),
    put: vegpont({ cimke: 'Autók', osszefoglalo: 'Hirdetés módosítása', jog: 'hirdetesSzerkesztes', leiras: 'Ha az ár csökken, a kedvencnek jelölők e-mailt kapnak.', parameterek: [ID('Az autó')], keresTorzs: torzs(hivatkozas('AutoUrlap')), hibak: [400, 404] }),
    delete: vegpont({ cimke: 'Autók', osszefoglalo: 'Hirdetés törlése', jog: 'hirdetesTorles', parameterek: [ID('Az autó')], hibak: [404] }),
};
p['/api/autok/{id}/esemeny'] = { post: vegpont({ cimke: 'Autók', osszefoglalo: 'Statisztika: megtekintés vagy telefonszám-megjelenítés', parameterek: [ID('Az autó')], keresTorzs: torzs(objektum({ tipus: felsorolas(['megtekintes', 'telefon'], 'Esemény típusa') })), hibak: [400, 404, 429] }) };
p['/api/autok/{id}/allapot'] = {
    patch: vegpont({
        cimke: 'Autók', osszefoglalo: 'Gyors módosítás: státusz, láthatóság, kiemelés, lejárat', jog: 'hirdetesSzerkesztes', parameterek: [ID('Az autó')],
        leiras: 'Legalább egy mezőt meg kell adni. Elkelt státusznál az eladási dátum és ár automatikusan kitöltődik.',
        keresTorzs: torzs(objektum({ statusz: felsorolas(['elerheto', 'foglalt', 'elkelt'], 'Új státusz'), lathato: logikai('Látható'), kiemelt: logikai('Kiemelt'), lejarat: szoveg('A hirdetés lejárata (dátum)') })),
        hibak: [400, 404],
    }),
};
p['/api/kepek'] = {
    post: vegpont({ cimke: 'Autók', osszefoglalo: 'Kép feltöltése (Cloudinary)', jog: 'hirdetesSzerkesztes', keresTorzs: torzs(objektum({ kep: szoveg('A kép data URL-ként (base64)') }, ['kep'])), valaszKod: 201, hibak: [400, 429, 502] }),
    delete: vegpont({ cimke: 'Autók', osszefoglalo: 'Feltöltött, de el nem mentett képek törlése', jog: 'hirdetesSzerkesztes', keresTorzs: torzs(objektum({ publicIds: { type: 'array', items: { type: 'string' } } })) }),
};

// Érdeklődések
p['/api/erdeklodesek'] = {
    post: vegpont({
        cimke: 'Érdeklődések', osszefoglalo: 'Érdeklődés küldése egy autóról',
        leiras: 'Spamvédelem: a kitöltésnek legalább 3 másodpercig kell tartania (kezdes), és a rejtett weboldal mezőnek üresnek kell lennie.',
        keresTorzs: torzs(objektum({
            auto: szoveg('Az autó azonosítója'), nev: szoveg('Név', 'Kiss Anna'), email: szoveg('E-mail', 'anna@pelda.hu'), telefon: szoveg('Telefon (nem kötelező)'),
            uzenet: szoveg('Üzenet (10–3000 karakter)'), adatkezeles: logikai('Elfogadta az adatkezelést', true), kezdes: szam('Az űrlap megnyitásának ideje (Date.now())'), weboldal: szoveg('Rejtett mező, üresen kell hagyni', ''),
        }, ['auto', 'nev', 'email', 'uzenet', 'adatkezeles', 'kezdes'])),
        valaszKod: 201, hibak: [400, 404, 429],
    }),
};
p['/api/admin/erdeklodesek'] = { get: vegpont({ cimke: 'Érdeklődések', osszefoglalo: 'Érdeklődések listája', jog: 'erdeklodesKezeles', parameterek: [lekerdezes('statusz', 'Státusz (uj, folyamatban, lezart)'), lekerdezes('auto', 'Csak egy autóhoz'), lekerdezes('oldal', 'Oldalszám', { type: 'integer' })] }) };
p['/api/admin/erdeklodesek/{id}'] = {
    patch: vegpont({ cimke: 'Érdeklődések', osszefoglalo: 'Státusz vagy belső megjegyzés módosítása', jog: 'erdeklodesKezeles', parameterek: [ID('Az érdeklődés')], keresTorzs: torzs(objektum({ statusz: felsorolas(['uj', 'folyamatban', 'lezart']), megjegyzes: szoveg('Belső megjegyzés') })), hibak: [400, 404] }),
    delete: vegpont({ cimke: 'Érdeklődések', osszefoglalo: 'Érdeklődés törlése', jog: 'erdeklodesTorles', parameterek: [ID('Az érdeklődés')], hibak: [404] }),
};

// Telephelyek
p['/api/telephelyek'] = {
    get: vegpont({ cimke: 'Telephelyek', osszefoglalo: 'Telephelyek listája' }),
    post: vegpont({ cimke: 'Telephelyek', osszefoglalo: 'Új telephely', jog: 'telephelyKezeles', keresTorzs: torzs(hivatkozas('Telephely')), valaszKod: 201, hibak: [400] }),
};
p['/api/telephelyek/{id}'] = {
    put: vegpont({ cimke: 'Telephelyek', osszefoglalo: 'Telephely módosítása', jog: 'telephelyKezeles', parameterek: [ID('A telephely')], keresTorzs: torzs(hivatkozas('Telephely')), hibak: [400, 404] }),
    delete: vegpont({ cimke: 'Telephelyek', osszefoglalo: 'Telephely törlése', jog: 'telephelyKezeles', parameterek: [ID('A telephely')], hibak: [404, 409] }),
};

// Webshop – termékek
const TERMEK = 'Webshop – termékek';
p['/api/alkatreszek'] = {
    get: vegpont({
        cimke: TERMEK, osszefoglalo: 'Termékek listája szűréssel és lapozással',
        parameterek: [
            lekerdezes('q', 'Szabadszavas keresés'), lekerdezes('kategoria', 'Kategória (vesszővel több is): ' + Object.keys(KATEGORIAK).join(', ')),
            lekerdezes('gyarto', 'Gyártó'), lekerdezes('minAr', 'Minimum ár'), lekerdezes('maxAr', 'Maximum ár'),
            lekerdezes('keszleten', 'Csak készleten lévők (1)'), lekerdezes('akcios', 'Csak akciósak (1)'),
            lekerdezes('autoMarka', '„Melyik autódhoz?”: márka'), lekerdezes('autoModell', 'Modell'), lekerdezes('autoEvjarat', 'Évjárat'),
            lekerdezes('rendezes', 'ujElol, arNovekvo, arCsokkeno, nepszeru, nevSzerint'), lekerdezes('oldal', 'Oldalszám', { type: 'integer' }), lekerdezes('limit', 'Találat oldalanként (max 50)', { type: 'integer' }),
        ],
    }),
};
p['/api/alkatreszek/szurok'] = { get: vegpont({ cimke: TERMEK, osszefoglalo: 'A szűrőpanel adatai (kategóriák, gyártók, márkák, ártartomány)' }) };
p['/api/alkatreszek/autohoz/{autoId}'] = { get: vegpont({ cimke: TERMEK, osszefoglalo: 'Egy autóhoz illő alkatrészek (az autó adatlapjára)', parameterek: [utvonalParameter('autoId', 'Az autó azonosítója vagy slugja')], hibak: [404] }) };
p['/api/alkatreszek/{slug}'] = { get: vegpont({ cimke: TERMEK, osszefoglalo: 'Egy termék adatlapja és a hasonló termékek', parameterek: [utvonalParameter('slug', 'A termék azonosítója vagy slugja')], hibak: [404] }) };
p['/api/alkatreszek/{id}/ertesites'] = {
    post: vegpont({
        cimke: TERMEK, osszefoglalo: 'Értesíts, ha újra kapható',
        leiras: 'Csak elfogyott termékre lehet feliratkozni. Amikor a termék újra kapható, egy e-mailt küldünk, és a feliratkozás törlődik.',
        parameterek: [utvonalParameter('id', 'A termék azonosítója vagy slugja')],
        keresTorzs: torzs(objektum({ email: szoveg('E-mail cím', 'anna@pelda.hu') }, ['email'])),
        hibak: [400, 404, 409, 429],
    }),
};
p['/api/admin/alkatreszek'] = {
    get: vegpont({
        cimke: TERMEK, osszefoglalo: 'Termékek az admin listához (rejtettek is)', jog: 'alkatreszSzerkesztes',
        parameterek: [lekerdezes('q', 'Keresés'), lekerdezes('kategoria', 'Kategória'), lekerdezes('keszlet', 'elfogyott vagy alacsony'), lekerdezes('lathatosag', 'rejtett vagy akcios'), lekerdezes('rendezes', 'Rendezés (pl. keszlet)')],
    }),
    post: vegpont({ cimke: TERMEK, osszefoglalo: 'Új termék', jog: 'alkatreszSzerkesztes', keresTorzs: torzs(hivatkozas('AlkatreszUrlap')), valaszKod: 201, hibak: [400] }),
};
p['/api/admin/alkatreszek/{id}'] = {
    get: vegpont({ cimke: TERMEK, osszefoglalo: 'Egy termék a szerkesztőhöz', jog: 'alkatreszSzerkesztes', parameterek: [ID('A termék')], hibak: [404] }),
    put: vegpont({ cimke: TERMEK, osszefoglalo: 'Termék módosítása', jog: 'alkatreszSzerkesztes', parameterek: [ID('A termék')], keresTorzs: torzs(hivatkozas('AlkatreszUrlap')), hibak: [400, 404] }),
    patch: vegpont({
        cimke: TERMEK, osszefoglalo: 'Gyors módosítás a listából', jog: 'alkatreszSzerkesztes', leiras: 'Ha a termék újra kapható lesz, a feliratkozók e-mailt kapnak.', parameterek: [ID('A termék')],
        keresTorzs: torzs(objektum({ keszlet: egesz('Készlet', 3), ar: egesz('Ár'), akciosAr: egesz('Akciós ár vagy null'), lathato: logikai('Látható'), kiemelt: logikai('Kiemelt') })),
        hibak: [400, 404],
    }),
    delete: vegpont({ cimke: TERMEK, osszefoglalo: 'Termék törlése', jog: 'alkatreszTorles', parameterek: [ID('A termék')], hibak: [404] }),
};

// Webshop – kosár és rendelés
const RENDELES = 'Webshop – kosár és rendelés';
p['/api/kosar'] = { post: vegpont({ cimke: RENDELES, osszefoglalo: 'A kosár ellenőrzése és az összegek kiszámolása', leiras: 'Az árakat, a szállítást és a kupon kedvezményét mindig a szerver számolja.', keresTorzs: torzs(hivatkozas('Kosar')), hibak: [429] }) };
p['/api/rendelesek'] = {
    post: vegpont({
        cimke: RENDELES, osszefoglalo: 'Rendelés leadása',
        leiras: 'Kártyás fizetésnél a válaszban van a Stripe fizetési oldal címe (fizetesUrl). A válaszban kapott kulcs kell a rendelés megtekintéséhez.',
        keresTorzs: torzs(hivatkozas('Rendeles')), valaszKod: 201, hibak: [400, 409, 429, 502],
    }),
};
const RENDELES_SZAM = utvonalParameter('szam', 'Rendelésszám, pl. VX-2026-00001');
const KULCS = lekerdezes('kulcs', 'A rendeléskor kapott hozzáférési kulcs (a visszaigazoló e-mailben is benne van)');
p['/api/rendelesek/{szam}'] = { get: vegpont({ cimke: RENDELES, osszefoglalo: 'Egy rendelés adatai (a vevőnek)', parameterek: [RENDELES_SZAM, KULCS], hibak: [404] }) };
p['/api/rendelesek/{szam}/szamla'] = {
    get: vegpont({
        cimke: RENDELES, osszefoglalo: 'A rendelés számlája PDF-ben', valasz: 'PDF fájl (application/pdf)',
        parameterek: [RENDELES_SZAM, KULCS, lekerdezes('sztorno', 'A sztornó számla kell (1)')], hibak: [404, 502, 503],
    }),
};
p['/api/rendelesek/{szam}/lemondas'] = {
    post: vegpont({
        cimke: RENDELES, osszefoglalo: 'A vevő lemondja a rendelését (amíg nincs feladva)',
        leiras: 'A rendelés kulcsával vagy bejelentkezve. Csak „fizetésre vár”, „új” vagy „összekészítés alatt” állapotban. Kártyás fizetésnél az összeg automatikusan visszajár, a még nyitott fizetési oldal lezárul.',
        parameterek: [RENDELES_SZAM, KULCS], keresTorzs: { required: false, content: jsonTartalom(objektum({ ok: szoveg('Indoklás (nem kötelező, max. 300 karakter)') })) },
        hibak: [404, 409, 429, 502],
    }),
};
p['/api/rendelesek/{szam}/fizetes'] = { post: vegpont({ cimke: RENDELES, osszefoglalo: 'Kártyás fizetés újraindítása', parameterek: [RENDELES_SZAM, KULCS], hibak: [404, 409, 502] }) };
p['/api/admin/rendelesek'] = {
    get: vegpont({
        cimke: RENDELES, osszefoglalo: 'Rendelések listája', jog: 'rendelesKezeles',
        parameterek: [lekerdezes('statusz', 'Státusz: nyitott, ' + Object.keys(RENDELES_STATUSZOK).join(', ')), lekerdezes('q', 'Keresés (rendelésszám, név, e-mail)'), lekerdezes('oldal', 'Oldalszám', { type: 'integer' })],
    }),
};
p['/api/admin/rendelesek/{id}'] = {
    patch: vegpont({
        cimke: RENDELES, osszefoglalo: 'Rendelés kezelése: státusz, fizetés rögzítése, számla, megjegyzés', jog: 'rendelesKezeles',
        leiras: 'Lemondáskor a készlet visszakerül, kártyás fizetésnél a Stripe visszatéríti az összeget, a számlát sztornózzuk. '
            + 'Csomagkövetés csak futáros szállításnál adható meg (null: törlés); feladott rendelésnél a vevő e-mailt kap róla.',
        parameterek: [ID('A rendelés')],
        keresTorzs: torzs(objektum({
            statusz: felsorolas(Object.keys(RENDELES_STATUSZOK), 'Új státusz'), megjegyzes: szoveg('Megjegyzés a státuszváltáshoz'),
            fizetve: logikai('Átutalás megérkezett'), szamla: logikai('Számla kiállításának újrapróbálása'), belsoMegjegyzes: szoveg('Belső megjegyzés'),
            csomagkovetes: objektum({
                futar: felsorolas(FUTAROK, 'Futárszolgálat'),
                csomagszam: szoveg('Csomagszám (4–40 karakter: betű, szám, kötőjel)', '12345678901'),
                link: szoveg('A futártól kapott követési link (nem kötelező, csak https://)'),
            }, ['futar', 'csomagszam']),
        })),
        hibak: [400, 404, 409, 502],
    }),
};
p['/api/admin/rendelesek/{id}/szamla'] = { get: vegpont({ cimke: RENDELES, osszefoglalo: 'A rendelés számlája PDF-ben (munkatársnak)', jog: 'rendelesKezeles', valasz: 'PDF fájl (application/pdf)', parameterek: [ID('A rendelés'), lekerdezes('sztorno', 'A sztornó számla kell (1)')], hibak: [404, 502, 503] }) };

// Értékelések
const ERTEKELES_ID = utvonalParameter('id', 'A termék azonosítója vagy slugja');
p['/api/alkatreszek/{id}/ertekelesek'] = {
    get: vegpont({ cimke: 'Értékelések', osszefoglalo: 'Egy termék jóváhagyott értékelései', leiras: 'Bejelentkezve a saját értékelés és az is benne van, hogy írhat-e (irhat).', parameterek: [ERTEKELES_ID], hibak: [404] }),
    post: vegpont({
        cimke: 'Értékelések', osszefoglalo: 'Saját értékelés írása vagy módosítása', jog: 'bejelentkezes',
        leiras: 'Csak az írhat, akinek van teljesített rendelése ezzel a termékkel. Az értékelés az admin jóváhagyása után jelenik meg (módosítás után újra jóvá kell hagyni).',
        parameterek: [ERTEKELES_ID], keresTorzs: torzs(hivatkozas('Ertekeles')), valaszKod: 201, hibak: [400, 403, 404, 429],
    }),
    delete: vegpont({ cimke: 'Értékelések', osszefoglalo: 'Saját értékelés törlése', jog: 'bejelentkezes', parameterek: [ERTEKELES_ID], hibak: [404] }),
};
p['/api/admin/ertekelesek'] = { get: vegpont({ cimke: 'Értékelések', osszefoglalo: 'Értékelések státusz szerint, és a darabszámok', jog: 'ertekelesKezeles', parameterek: [lekerdezes('statusz', 'fuggo (alapértelmezett), jovahagyva vagy elutasitva')] }) };
p['/api/admin/ertekelesek/{id}'] = {
    patch: vegpont({ cimke: 'Értékelések', osszefoglalo: 'Jóváhagyás vagy elutasítás', jog: 'ertekelesKezeles', parameterek: [ID('Az értékelés')], keresTorzs: torzs(objektum({ statusz: felsorolas(['jovahagyva', 'elutasitva']) }, ['statusz'])), hibak: [400, 404] }),
    delete: vegpont({ cimke: 'Értékelések', osszefoglalo: 'Értékelés törlése', jog: 'ertekelesKezeles', parameterek: [ID('Az értékelés')], hibak: [404] }),
};

// Kuponok
p['/api/admin/kuponok'] = {
    get: vegpont({ cimke: 'Kuponok', osszefoglalo: 'Kuponok listája', jog: 'kuponKezeles' }),
    post: vegpont({ cimke: 'Kuponok', osszefoglalo: 'Új kupon', jog: 'kuponKezeles', keresTorzs: torzs(hivatkozas('Kupon')), valaszKod: 201, hibak: [400, 409] }),
};
p['/api/admin/kuponok/{id}'] = {
    patch: vegpont({ cimke: 'Kuponok', osszefoglalo: 'Kupon be- vagy kikapcsolása', jog: 'kuponKezeles', parameterek: [ID('A kupon')], keresTorzs: torzs(objektum({ aktiv: logikai('Aktív', false) }, ['aktiv'])), hibak: [400, 404] }),
    delete: vegpont({ cimke: 'Kuponok', osszefoglalo: 'Kupon törlése', jog: 'kuponKezeles', parameterek: [ID('A kupon')], hibak: [404] }),
};

// Admin
p['/api/admin/dashboard'] = { get: vegpont({ cimke: 'Admin', osszefoglalo: 'Dashboard: bevétel, készlet, statisztikák', jog: 'kezelofelulet', leiras: 'Pénzügyi adatok csak a `penzugy` joggal (admin).', parameterek: [lekerdezes('idoszak', 'Időszak napokban: 30 (alapértelmezett), 90, 365 vagy osszes')] }) };
p['/api/admin/autok'] = {
    get: vegpont({
        cimke: 'Admin', osszefoglalo: 'Hirdetések az admin listához (rejtettek is)', jog: 'kezelofelulet',
        parameterek: [lekerdezes('q', 'Keresés'), lekerdezes('statusz', 'Státusz'), lekerdezes('lathatosag', 'rejtett, lejart vagy kiemelt'), lekerdezes('rendezes', 'Rendezés')],
    }),
};

// Felhasználók
p['/api/felhasznalok'] = {
    get: vegpont({ cimke: 'Felhasználók', osszefoglalo: 'Felhasználók listája', jog: 'felhasznaloKezeles' }),
    post: vegpont({ cimke: 'Felhasználók', osszefoglalo: 'Új felhasználó (pl. értékesítő)', jog: 'felhasznaloKezeles', keresTorzs: torzs(hivatkozas('Felhasznalo')), valaszKod: 201, hibak: [400, 409] }),
};
p['/api/felhasznalok/{id}'] = {
    put: vegpont({ cimke: 'Felhasználók', osszefoglalo: 'Felhasználó módosítása (név, e-mail, szerepkör)', jog: 'felhasznaloKezeles', parameterek: [ID('A felhasználó')], keresTorzs: torzs(hivatkozas('Felhasznalo')), hibak: [400, 404, 409] }),
    delete: vegpont({ cimke: 'Felhasználók', osszefoglalo: 'Felhasználó törlése', jog: 'felhasznaloKezeles', leiras: 'A termékértékelései is törlődnek.', parameterek: [ID('A felhasználó')], hibak: [404, 409] }),
};

const apiLeiras = () => ({
    openapi: '3.0.3',
    info: {
        title: 'Veltrix Autók API',
        version: '1.0.0',
        description: 'A Veltrix használtautó-kereskedés és tuning webshop backendje.\n\n'
            + '**Bejelentkezés:** a „Bejelentkezés és fiók” résznél a POST /api/auth/bejelentkezes végponttal lehet belépni '
            + '(Try it out). Utána a böngésző a munkamenet sütit a többi kérésnél is elküldi, így a védett végpontok is kipróbálhatók.\n\n'
            + '**Figyelem:** a kipróbált kérések valódiak, a beállított adatbázisba írnak!',
    },
    servers: [{ url: '/', description: 'Ez a szerver' }],
    tags: cimkek,
    paths: p,
    components: {
        schemas: semak,
        securitySchemes: {
            munkamenet: { type: 'apiKey', in: 'cookie', name: 'connect.sid', description: 'Munkamenet süti, a bejelentkezés után a böngésző küldi' },
        },
    },
});

module.exports = { apiLeiras };
