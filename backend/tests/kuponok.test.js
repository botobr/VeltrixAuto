// A kuponok szabályai adatbázis nélkül (a Mongoose metódusait kamu függvényre cseréljük).
// Főleg a határeseteket nézzük: pont a lejáratkor, pont a korlátnál, pont a minimális összegnél.
const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const KuponModel = require('../models/Kupon');
const {
    kodTisztitasa, kedvezmenySzamitas, kuponEllenorzese, kuponFelhasznalasa, kuponVisszaadasa, kuponUrlapEllenorzese,
} = require('../utils/kuponok');

const eredetiFindOne = KuponModel.findOne;
const eredetiUpdateOne = KuponModel.updateOne;
afterEach(() => {
    KuponModel.findOne = eredetiFindOne;
    KuponModel.updateOne = eredetiUpdateOne;
});

const MOST = new Date('2026-12-07T12:00:00Z');

// egy kupon "az adatbázisból"
const kupon = (felulir = {}) => ({
    _id: 'k1', kod: 'TAVASZ10', tipus: 'szazalek', ertek: 10, minRendeles: 0,
    ervenyesTol: null, ervenyesIg: null, maxFelhasznalas: null, felhasznalva: 0, aktiv: true,
    ...felulir,
});

const ellenoriz = (adat, osszeg = 10000) => {
    let keresett = null;
    KuponModel.findOne = async (feltetel) => {
        keresett = feltetel;
        return adat;
    };
    return kuponEllenorzese('tavasz10', osszeg, MOST).then((eredmeny) => ({ ...eredmeny, keresett }));
};

test('kód tisztítása: szóköz nélkül, nagybetűvel, legfeljebb 30 karakter', () => {
    assert.equal(kodTisztitasa('  tavasz10 '), 'TAVASZ10');
    assert.equal(kodTisztitasa('a'.repeat(40)).length, 30);
    assert.equal(kodTisztitasa({ $ne: null }), '');
    assert.equal(kodTisztitasa(undefined), '');
});

test('kedvezmény: százalék kerekítve, fix összeg legfeljebb a termékek ára', () => {
    assert.equal(kedvezmenySzamitas(null, 10000), 0);
    assert.equal(kedvezmenySzamitas({ tipus: 'szazalek', ertek: 10 }, 33333), 3333);
    assert.equal(kedvezmenySzamitas({ tipus: 'szazalek', ertek: 15 }, 999), 150);
    assert.equal(kedvezmenySzamitas({ tipus: 'osszeg', ertek: 1000 }, 5000), 1000);
    assert.equal(kedvezmenySzamitas({ tipus: 'osszeg', ertek: 5000 }, 5000), 5000);
    assert.equal(kedvezmenySzamitas({ tipus: 'osszeg', ertek: 5000 }, 3000), 3000);
});

test('kupon ellenőrzése: kód nélkül nincs hiba, a nem létező és a kikapcsolt kupon hibás', async () => {
    KuponModel.findOne = async () => {
        throw new Error('nem kellene keresni');
    };
    assert.deepEqual(await kuponEllenorzese('   ', 10000, MOST), { kupon: null, hiba: null });

    const nincs = await ellenoriz(null);
    assert.deepEqual(nincs.keresett, { kod: 'TAVASZ10' }, 'a tisztított kódra keres');
    assert.match(nincs.hiba, /nem létezik/);
    assert.match((await ellenoriz(kupon({ aktiv: false }))).hiba, /nem létezik/);
    assert.equal((await ellenoriz(kupon())).hiba, null);
});

test('kupon ellenőrzése: érvényesség kezdete és vége, határnapokkal', async () => {
    assert.match((await ellenoriz(kupon({ ervenyesTol: new Date(MOST.getTime() + 1) }))).hiba, /még nem érvényes/);
    assert.equal((await ellenoriz(kupon({ ervenyesTol: new Date(MOST) }))).hiba, null, 'pont a kezdetkor már érvényes');
    assert.match((await ellenoriz(kupon({ ervenyesIg: new Date(MOST.getTime() - 1) }))).hiba, /lejárt/);
    assert.equal((await ellenoriz(kupon({ ervenyesIg: new Date(MOST) }))).hiba, null, 'pont a lejáratkor még érvényes');
});

test('kupon ellenőrzése: felhasználási korlát és minimális rendelés, határértékekkel', async () => {
    assert.match((await ellenoriz(kupon({ maxFelhasznalas: 3, felhasznalva: 3 }))).hiba, /már felhasználták/);
    assert.equal((await ellenoriz(kupon({ maxFelhasznalas: 3, felhasznalva: 2 }))).hiba, null);
    assert.equal((await ellenoriz(kupon({ maxFelhasznalas: null, felhasznalva: 1000 }))).hiba, null, 'korlát nélkül bármennyiszer');

    const kicsi = await ellenoriz(kupon({ minRendeles: 20000 }), 19999);
    assert.equal(kicsi.kupon, null);
    assert.equal(kicsi.hiba.replace(/\s/g, ' '), 'Ez a kupon 20 000 Ft feletti rendelésre érvényes.');
    const pont = await ellenoriz(kupon({ minRendeles: 20000 }), 20000);
    assert.equal(pont.hiba, null, 'pont a minimális összegnél már jó');
    assert.equal(pont.kupon.kod, 'TAVASZ10');
});

test('felhasználás: csak aktív kuponra és csak a korlátig (atomi feltétellel)', async () => {
    let feltetel = null;
    let modositas = null;
    KuponModel.updateOne = async (f, m) => {
        feltetel = f;
        modositas = m;
        return { modifiedCount: 1 };
    };
    assert.equal(await kuponFelhasznalasa(kupon({ maxFelhasznalas: 5 })), true);
    assert.deepEqual(feltetel, { _id: 'k1', aktiv: true, felhasznalva: { $lt: 5 } });
    assert.deepEqual(modositas, { $inc: { felhasznalva: 1 } });

    await kuponFelhasznalasa(kupon({ maxFelhasznalas: null }));
    assert.deepEqual(feltetel, { _id: 'k1', aktiv: true }, 'korlát nélkül nincs számláló feltétel');

    KuponModel.updateOne = async () => ({ modifiedCount: 0 });
    assert.equal(await kuponFelhasznalasa(kupon({ maxFelhasznalas: 5 })), false, 'ha közben elfogyott');
});

test('visszaadás: csak ha van kód, és nem megy nulla alá', async () => {
    const hivasok = [];
    KuponModel.updateOne = async (f, m) => {
        hivasok.push([f, m]);
    };
    await kuponVisszaadasa(null);
    await kuponVisszaadasa('');
    assert.equal(hivasok.length, 0);
    await kuponVisszaadasa('TAVASZ10');
    assert.deepEqual(hivasok, [[{ kod: 'TAVASZ10', felhasznalva: { $gt: 0 } }, { $inc: { felhasznalva: -1 } }]]);
});

test('admin űrlap: jó adatok', () => {
    const { adatok, hibak } = kuponUrlapEllenorzese({
        kod: ' nyar-2027 ', leiras: '  Nyári akció  ', tipus: 'osszeg', ertek: '5000', minRendeles: '20000',
        maxFelhasznalas: '50', ervenyesTol: '2027-06-01', ervenyesIg: '2027-06-01',
    });
    assert.deepEqual(hibak, []);
    assert.equal(adatok.kod, 'NYAR-2027');
    assert.equal(adatok.leiras, 'Nyári akció');
    assert.equal(adatok.ertek, 5000);
    assert.equal(adatok.minRendeles, 20000);
    assert.equal(adatok.maxFelhasznalas, 50);
    assert.equal(adatok.aktiv, true);

    const ures = kuponUrlapEllenorzese({ kod: 'ABC', tipus: 'szazalek', ertek: 90, maxFelhasznalas: '', minRendeles: '', aktiv: false });
    assert.deepEqual(ures.hibak, [], '90% még jó, a 3 karakteres kód is');
    assert.equal(ures.adatok.maxFelhasznalas, null);
    assert.equal(ures.adatok.minRendeles, 0);
    assert.equal(ures.adatok.ervenyesTol, null);
    assert.equal(ures.adatok.aktiv, false);
    assert.equal(kuponUrlapEllenorzese({ kod: 'ABC', tipus: 'osszeg', ertek: 1, leiras: 'x'.repeat(300) }).adatok.leiras.length, 200);
});

test('admin űrlap: határértékek és üres mezők (a mutációs teszt után)', () => {
    const hiba = (adat) => kuponUrlapEllenorzese({ kod: 'JO-KOD', tipus: 'osszeg', ertek: 1, ...adat }).hibak;
    assert.deepEqual(hiba({}), [], 'az 1 Ft-os kedvezmény még jó');
    assert.deepEqual(hiba({ maxFelhasznalas: 1 }), [], 'egyszer használható kupon');
    assert.deepEqual(hiba({ maxFelhasznalas: null, minRendeles: null, ervenyesTol: null, ervenyesIg: '' }), [], 'a null és az üres mező: nincs megadva');
    const nullos = kuponUrlapEllenorzese({ kod: 'ABC', tipus: 'osszeg', ertek: 5, ervenyesTol: null, ervenyesIg: '' }).adatok;
    assert.equal(nullos.ervenyesTol, null, 'a null nem lehet 1970. január 1.');
    assert.equal(nullos.ervenyesIg, null);
    assert.deepEqual(hiba({ ervenyesTol: '2027-06-02' }), [], 'csak kezdet, vég nélkül');
    assert.deepEqual(hiba({ ervenyesIg: '2027-06-02' }), [], 'csak vég, kezdet nélkül');
    assert.match(hiba({ kod: 'ÉABC-1' })[0], /3–30 karakter/, 'a kód elején sem lehet tiltott jel');
    assert.match(hiba({ kod: 'ABC-1É' })[0], /3–30 karakter/, 'a kód végén sem lehet tiltott jel');
    assert.equal(kuponUrlapEllenorzese({ kod: 'ABC', tipus: 'osszeg', ertek: 5 }).adatok.leiras, '', 'leírás nélkül üres');
});

test('admin űrlap: hibás adatok', () => {
    const hiba = (adat) => kuponUrlapEllenorzese({ kod: 'JO-KOD', tipus: 'szazalek', ertek: 10, ...adat }).hibak;
    assert.equal(hiba({}).length, 0);
    assert.match(hiba({ kod: 'AB' })[0], /3–30 karakter/);
    assert.match(hiba({ kod: 'ROSSZ KOD!' })[0], /3–30 karakter/);
    assert.match(hiba({ tipus: 'ajandek' })[0], /típusát/);
    assert.match(hiba({ ertek: 0 })[0], /pozitív egész/);
    assert.match(hiba({ ertek: 1.5 })[0], /pozitív egész/);
    assert.match(hiba({ ertek: 91 })[0], /legfeljebb 90%/);
    assert.equal(hiba({ tipus: 'osszeg', ertek: 91 }).length, 0, 'fix összegnél nincs 90-es korlát');
    assert.match(hiba({ minRendeles: -1 })[0], /nem lehet negatív/);
    assert.match(hiba({ minRendeles: 10.5 })[0], /nem lehet negatív/);
    assert.match(hiba({ maxFelhasznalas: 0 })[0], /legalább 1/);
    assert.match(hiba({ maxFelhasznalas: 2.5 })[0], /legalább 1/);
    assert.match(hiba({ ervenyesTol: 'holnap' })[0], /Érvényesség kezdete: érvénytelen dátum/);
    assert.match(hiba({ ervenyesIg: 'nem dátum' })[0], /Érvényesség vége: érvénytelen dátum/);
    assert.match(hiba({ ervenyesTol: '2027-06-02', ervenyesIg: '2027-06-01' })[0], /nem lehet a kezdete előtt/);
});
