// Az értékelések segédfüggvényei (adatbázis nélkül).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ertekelesEllenorzese, nevRovidites } = require('../utils/ertekelesek');
const { emailTisztitasa } = require('../utils/keszletErtesitesek');

test('név rövidítése: vezetéknév + a keresztnév kezdőbetűje', () => {
    assert.equal(nevRovidites('Kovács Bence'), 'Kovács B.');
    assert.equal(nevRovidites('  Nagy   Anna Mária '), 'Nagy A.');
    assert.equal(nevRovidites('Vilma'), 'Vilma');
    assert.equal(nevRovidites(''), 'Vásárló');
    assert.equal(nevRovidites(undefined), 'Vásárló');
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
