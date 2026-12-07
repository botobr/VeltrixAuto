// A webshop számolásai adatbázis nélkül: egységár, kosár tisztítása, fizetési módok, rendelés végösszege.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { egysegar, fizetesiModok, kosarTetelek, rendelesSzamitas } = require('../utils/webshop');

const ID1 = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const ID2 = 'bbbbbbbbbbbbbbbbbbbbbbbb';

test('egységár: az akciós ár, ha kisebb a normál árnál', () => {
    assert.equal(egysegar({ ar: 10000, akciosAr: 8000 }), 8000);
    assert.equal(egysegar({ ar: 10000, akciosAr: 10000 }), 10000, 'egyenlőnél nincs akció');
    assert.equal(egysegar({ ar: 10000, akciosAr: 12000 }), 10000);
    assert.equal(egysegar({ ar: 10000, akciosAr: null }), 10000);
    assert.equal(egysegar({ ar: 10000 }), 10000);
    assert.equal(egysegar({ ar: 10000, akciosAr: 0 }), 0, 'a 0 Ft is akciós ár');
});

test('kosár: csak érvényes azonosító és pozitív egész mennyiség marad', () => {
    assert.deepEqual(kosarTetelek(null), []);
    assert.deepEqual(kosarTetelek('szoveg'), []);
    assert.deepEqual(kosarTetelek([
        { id: ID1, mennyiseg: 2 },
        { id: 'rossz', mennyiseg: 1 },
        { id: { $ne: null }, mennyiseg: 1 },
        { id: ID2, mennyiseg: 0 },
        { id: ID2, mennyiseg: -1 },
        { id: ID2, mennyiseg: 1.5 },
        null,
        { id: ID2, mennyiseg: '3' },
    ]), [{ id: ID1, mennyiseg: 2 }, { id: ID2, mennyiseg: 3 }]);
});

test('kosár: az azonosító pontosan 24 hexadecimális karakter, és csak szöveg lehet (a mutációs teszt után)', () => {
    assert.deepEqual(kosarTetelek([{ id: [ID1], mennyiseg: 1 }]), [], 'tömbben küldött azonosító nem jó (a regex szöveggé alakítaná)');
    assert.deepEqual(kosarTetelek([{ id: 'x' + ID1, mennyiseg: 1 }]), [], 'előtte nem lehet más');
    assert.deepEqual(kosarTetelek([{ id: ID1 + 'x', mennyiseg: 1 }]), [], 'utána sem lehet más');
    assert.deepEqual(kosarTetelek([{ id: ID1.toUpperCase(), mennyiseg: 1 }]), [{ id: ID1.toUpperCase(), mennyiseg: 1 }], 'nagybetűvel is jó');
});

test('kosár: azonos termék összeadva, darabonként legfeljebb 99, legfeljebb 30 tétel', () => {
    assert.deepEqual(kosarTetelek([{ id: ID1, mennyiseg: 60 }, { id: ID1, mennyiseg: 60 }]), [{ id: ID1, mennyiseg: 99 }]);
    assert.deepEqual(kosarTetelek([{ id: ID1, mennyiseg: 500 }]), [{ id: ID1, mennyiseg: 99 }]);
    assert.deepEqual(kosarTetelek([{ id: ID1, mennyiseg: 99 }]), [{ id: ID1, mennyiseg: 99 }]);

    const sok = [];
    for (let i = 0; i < 40; i++) {
        sok.push({ id: String(i).padStart(24, '0'), mennyiseg: 1 });
    }
    assert.equal(kosarTetelek(sok).length, 30);

    // a 60. sor után már nem nézzük (ne lehessen végtelen hosszú listával terhelni)
    const hosszu = [];
    for (let i = 0; i < 60; i++) {
        hosszu.push({ id: 'rossz', mennyiseg: 1 });
    }
    hosszu.push({ id: ID1, mennyiseg: 1 });
    assert.deepEqual(kosarTetelek(hosszu), []);
});

test('fizetési módok a szállítási módhoz; kártya csak ha a Stripe be van állítva', () => {
    const kulcsok = (modok) => modok.map((mod) => mod.kulcs);
    assert.deepEqual(kulcsok(fizetesiModok('futar', { kartyaElerheto: false })), ['atutalas', 'utanvet']);
    assert.deepEqual(kulcsok(fizetesiModok('futar', { kartyaElerheto: true })), ['kartya', 'atutalas', 'utanvet']);
    assert.deepEqual(kulcsok(fizetesiModok('szemelyes', { kartyaElerheto: true })), ['kartya', 'atutalas', 'helyszinen']);
    assert.deepEqual(kulcsok(fizetesiModok(null, { kartyaElerheto: false })), ['atutalas', 'utanvet', 'helyszinen']);

    const utanvet = fizetesiModok('futar', { kartyaElerheto: true }).find((mod) => mod.kulcs === 'utanvet');
    assert.deepEqual(utanvet, { kulcs: 'utanvet', nev: 'Utánvét (fizetés a futárnál)', dij: 590, online: false });
    assert.equal(fizetesiModok('futar', { kartyaElerheto: true })[0].online, true);
});

// egy tétel a számoláshoz
const tetel = (ar, mennyiseg, akciosAr = null) => ({ alkatresz: { ar: ar, akciosAr: akciosAr }, mennyiseg: mennyiseg });

test('rendelés összege: sorok, akciós ár, utánvét díja, végösszeg', () => {
    const { sorok, osszegek } = rendelesSzamitas({ tetelek: [tetel(10000, 2), tetel(5000, 1, 4000)], szallitasiMod: 'futar', fizetesiMod: 'utanvet' });
    assert.deepEqual(sorok.map((sor) => [sor.egysegar, sor.mennyiseg, sor.sorosszeg]), [[10000, 2, 20000], [4000, 1, 4000]]);
    assert.deepEqual(osszegek, { termekek: 24000, kedvezmeny: 0, szallitas: 2490, kezelesiDij: 590, vegosszeg: 27080 });
});

test('ingyenes szállítás: pont 100 000 Ft-tól, a kupon levonása után számolva', () => {
    assert.equal(rendelesSzamitas({ tetelek: [tetel(100000, 1)], szallitasiMod: 'futar', fizetesiMod: 'atutalas' }).osszegek.szallitas, 0);
    assert.equal(rendelesSzamitas({ tetelek: [tetel(99999, 1)], szallitasiMod: 'futar', fizetesiMod: 'atutalas' }).osszegek.szallitas, 2490);

    // 110 000 Ft, 10% kupon → 99 000 Ft → már nem ingyenes
    const kuponnal = rendelesSzamitas({ tetelek: [tetel(110000, 1)], szallitasiMod: 'futar', fizetesiMod: 'atutalas', kupon: { tipus: 'szazalek', ertek: 10 } });
    assert.deepEqual(kuponnal.osszegek, { termekek: 110000, kedvezmeny: 11000, szallitas: 2490, kezelesiDij: 0, vegosszeg: 101490 });
});

test('személyes átvétel díjmentes; ismeretlen mód esetén nincs díj', () => {
    const szemelyes = rendelesSzamitas({ tetelek: [tetel(5000, 1)], szallitasiMod: 'szemelyes', fizetesiMod: 'helyszinen' });
    assert.deepEqual(szemelyes.osszegek, { termekek: 5000, kedvezmeny: 0, szallitas: 0, kezelesiDij: 0, vegosszeg: 5000 });
    const ismeretlen = rendelesSzamitas({ tetelek: [tetel(5000, 1)], szallitasiMod: 'repulo', fizetesiMod: 'bitcoin' });
    assert.equal(ismeretlen.osszegek.vegosszeg, 5000);
    assert.equal(rendelesSzamitas({ tetelek: [], szallitasiMod: 'futar', fizetesiMod: null }).osszegek.termekek, 0);
});
