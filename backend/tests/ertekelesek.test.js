// Az értékelések segédfüggvényei (adatbázis nélkül).
const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const AlkatreszModel = require('../models/Alkatresz');
const ErtekelesModel = require('../models/Ertekeles');
const RendelesModel = require('../models/Rendeles');
const {
    csillagEloszlas, ertekelesEllenorzese, ertekelesOsszesites, ertekelesValasz, megvette, nevRovidites,
} = require('../utils/ertekelesek');
const { emailTisztitasa } = require('../utils/keszletErtesitesek');

test('név rövidítése: vezetéknév + a keresztnév kezdőbetűje', () => {
    assert.equal(nevRovidites('Kovács Bence'), 'Kovács B.');
    assert.equal(nevRovidites('  Nagy   Anna Mária '), 'Nagy A.');
    assert.equal(nevRovidites('Vilma'), 'Vilma');
    assert.equal(nevRovidites(''), 'Vásárló');
    assert.equal(nevRovidites(undefined), 'Vásárló');
});

test('értékelés ellenőrzése: határértékek és pontos hibaüzenetek (a mutációs teszt után)', () => {
    const jo = 'x'.repeat(10);
    assert.deepEqual(ertekelesEllenorzese({ csillag: 1, szoveg: jo }).hibak, [], 'pont 10 karakter és 1 csillag még jó');
    assert.deepEqual(ertekelesEllenorzese({ csillag: 5, szoveg: 'x'.repeat(1000) }).hibak, [], 'pont 1000 karakter még jó');
    assert.deepEqual(ertekelesEllenorzese({ csillag: 6, szoveg: jo }).hibak, ['Válassz 1 és 5 csillag között.']);
    assert.deepEqual(ertekelesEllenorzese({ csillag: 3, szoveg: 'x'.repeat(9) }).hibak, ['A vélemény legalább 10 karakter legyen.']);
    assert.deepEqual(ertekelesEllenorzese({ csillag: 3, szoveg: 'x'.repeat(1001) }).hibak, ['A vélemény legfeljebb 1000 karakter lehet.']);
});

test('értékelés ellenőrzése: csillag egész 1 és 5 között, szöveg 10–1000 karakter', () => {
    const jo = ertekelesEllenorzese({ csillag: '4', szoveg: '  Gyorsan megjött, jó minőség.  ' });
    assert.deepEqual(jo.hibak, []);
    assert.deepEqual(jo.adatok, { csillag: 4, szoveg: 'Gyorsan megjött, jó minőség.' });

    assert.equal(ertekelesEllenorzese({ csillag: 0, szoveg: 'Elég hosszú szöveg.' }).hibak.length, 1);
    assert.equal(ertekelesEllenorzese({ csillag: 2.5, szoveg: 'Elég hosszú szöveg.' }).hibak.length, 1);
    assert.equal(ertekelesEllenorzese({ csillag: 5, szoveg: 'Rövid' }).hibak.length, 1);
    assert.equal(ertekelesEllenorzese({ csillag: 5, szoveg: 12345678901 }).hibak.length, 1);
    assert.equal(ertekelesEllenorzese(null).hibak.length, 2);
});

test('készlet értesítés: az e-mail cím kisbetűs és szóköz nélküli, a rosszat elutasítja', () => {
    assert.equal(emailTisztitasa(' Anna@Pelda.HU '), 'anna@pelda.hu');
    assert.equal(emailTisztitasa('anna@pelda'), null);
    assert.equal(emailTisztitasa('nincs kukac'), null);
    assert.equal(emailTisztitasa(42), null);
    assert.equal(emailTisztitasa('a'.repeat(120) + '@pelda.hu'), null);
});

// ---------- az adatbázist használó függvények, kamu Mongoose metódusokkal ----------

const eredeti = {
    find: ErtekelesModel.find,
    updateOne: AlkatreszModel.updateOne,
    exists: RendelesModel.exists,
};
afterEach(() => {
    ErtekelesModel.find = eredeti.find;
    AlkatreszModel.updateOne = eredeti.updateOne;
    RendelesModel.exists = eredeti.exists;
});

// a find(...).select(...) láncot utánozza: a megadott értékelésekkel tér vissza
const kamuErtekelesek = (csillagok) => {
    const hivasok = [];
    ErtekelesModel.find = (feltetel) => {
        hivasok.push(feltetel);
        return {
            select: async (mezok) => {
                // csak a csillagokat kérjük le (nem kell a teljes értékelés)
                assert.equal(mezok, 'csillag');
                return csillagok.map((csillag) => ({ csillag: csillag }));
            },
        };
    };
    return hivasok;
};

test('átlag: csak a jóváhagyottakból, egy tizedesre kerekítve; értékelés nélkül null', async () => {
    const hivasok = kamuErtekelesek([5, 4, 4]);
    let mentes = null;
    AlkatreszModel.updateOne = async (feltetel, modositas) => {
        mentes = [feltetel, modositas];
    };
    assert.deepEqual(await ertekelesOsszesites('t1'), { atlag: 4.3, darab: 3 });
    assert.deepEqual(hivasok[0], { alkatresz: 't1', statusz: 'jovahagyva' });
    assert.deepEqual(mentes, [{ _id: 't1' }, { $set: { ertekelesAtlag: 4.3, ertekelesSzam: 3 } }]);

    kamuErtekelesek([5, 4]);
    assert.deepEqual(await ertekelesOsszesites('t1'), { atlag: 4.5, darab: 2 });
    kamuErtekelesek([]);
    assert.deepEqual(await ertekelesOsszesites('t1'), { atlag: null, darab: 0 });
    assert.deepEqual(mentes[1], { $set: { ertekelesAtlag: null, ertekelesSzam: 0 } });
});

test('eloszlás: csillagonként, 5-től 1-ig, a hiányzók 0-val', async () => {
    const hivasok = kamuErtekelesek([5, 5, 3, 1]);
    assert.deepEqual(await csillagEloszlas('t1'), [
        { csillag: 5, db: 2 }, { csillag: 4, db: 0 }, { csillag: 3, db: 1 }, { csillag: 2, db: 0 }, { csillag: 1, db: 1 },
    ]);
    assert.deepEqual(hivasok[0], { alkatresz: 't1', statusz: 'jovahagyva' });
});

test('megvette-e: teljesített rendelés a saját fiókjából vagy ugyanazzal az e-mail címmel', async () => {
    let feltetel = null;
    RendelesModel.exists = async (f) => {
        feltetel = f;
        return { _id: 'r1' };
    };
    assert.equal(await megvette({ _id: 'u1', email: 'anna@pelda.hu' }, 't1'), true);
    assert.deepEqual(feltetel, {
        statusz: 'teljesitve',
        'tetelek.alkatresz': 't1',
        $or: [{ felhasznalo: 'u1' }, { 'vevo.email': 'anna@pelda.hu' }],
    });
    RendelesModel.exists = async () => null;
    assert.equal(await megvette({ _id: 'u1', email: 'anna@pelda.hu' }, 't1'), false);
});

test('a nyilvános válaszban nincs benne a felhasználó azonosítója', () => {
    const valasz = ertekelesValasz({ _id: 'e1', alkatresz: 't1', felhasznalo: 'u1', nev: 'Kovács B.', csillag: 4, szoveg: 'Jó.', statusz: 'jovahagyva' });
    assert.equal(valasz.felhasznalo, undefined);
    assert.equal(valasz.alkatresz, undefined);
    assert.equal(valasz.nev, 'Kovács B.');
    assert.equal(valasz.csillag, 4);
});

