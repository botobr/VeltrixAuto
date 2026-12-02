// Kuponkódok: admin kezelés, beváltás a kosárban és a rendelésnél, felhasználás és visszaadás.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const KuponModel = require('../../models/Kupon');
const RendelesModel = require('../../models/Rendeles');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const NAP = 24 * 60 * 60 * 1000;

const tetel = (termek, mennyiseg = 1) => {
    return { id: String(termek._id), mennyiseg: mennyiseg };
};

const kuponMentese = (felulir = {}) => {
    return KuponModel.create({ kod: 'TAVASZ10', tipus: 'szazalek', ertek: 10, ...felulir });
};

test('admin kupont hoz létre; hibás adatot és ismétlődő kódot elutasít', async () => {
    const admin = await k.bejelentkezve('admin');

    const jo = await admin.post('/admin/kuponok', { kod: ' nyar-2027 ', tipus: 'osszeg', ertek: 5000, minRendeles: 20000, maxFelhasznalas: 50 });
    assert.equal(jo.status, 201);
    assert.equal(jo.adat.kupon.kod, 'NYAR-2027', 'a kód nagybetűs és szóköz nélküli');

    const ismetlodo = await admin.post('/admin/kuponok', { kod: 'NYAR-2027', tipus: 'osszeg', ertek: 1000 });
    assert.equal(ismetlodo.status, 409);

    const tulNagy = await admin.post('/admin/kuponok', { kod: 'MINDENT', tipus: 'szazalek', ertek: 95 });
    assert.equal(tulNagy.status, 400);
    assert.match(tulNagy.adat.hiba, /90%/);

    const lista = await admin.get('/admin/kuponok');
    assert.equal(lista.adat.kuponok.length, 1);

    // kikapcsolás és törlés
    const kikapcsolva = await admin.patch('/admin/kuponok/' + jo.adat.kupon._id, { aktiv: false });
    assert.equal(kikapcsolva.adat.kupon.aktiv, false);
    const torles = await admin.delete('/admin/kuponok/' + jo.adat.kupon._id);
    assert.equal(torles.status, 200);
    assert.equal(await KuponModel.countDocuments(), 0);
});

test('kosár: százalékos kupon a termékek árából; a kód kisbetűvel is jó', async () => {
    const termek = await k.alkatreszMentese({ ar: 33333, keszlet: 10 });
    await kuponMentese({ leiras: 'Tavaszi akció' });

    const valasz = await k.kliens().post('/kosar', { tetelek: [tetel(termek, 3)], szallitasiMod: 'futar', fizetesiMod: 'utanvet', kuponKod: 'tavasz10' });
    assert.equal(valasz.status, 200);
    assert.equal(valasz.adat.kuponHiba, null);
    assert.deepEqual(valasz.adat.kupon, { kod: 'TAVASZ10', leiras: 'Tavaszi akció', kedvezmeny: 10000 });
    // 99 999 Ft - 10 000 (kerekítve) = 89 999 Ft → nincs ingyenes szállítás
    assert.deepEqual(valasz.adat.osszegek, { termekek: 99999, kedvezmeny: 10000, szallitas: 2490, kezelesiDij: 590, vegosszeg: 93079 });
});

test('kosár: fix összegű kupon nem lehet több a termékek áránál', async () => {
    const termek = await k.alkatreszMentese({ ar: 3000, keszlet: 10 });
    await kuponMentese({ kod: 'AJANDEK', tipus: 'osszeg', ertek: 5000 });

    const valasz = await k.kliens().post('/kosar', { tetelek: [tetel(termek)], kuponKod: 'AJANDEK' });
    assert.equal(valasz.adat.osszegek.kedvezmeny, 3000);
    assert.equal(valasz.adat.osszegek.vegosszeg, 0);
});

test('kosár: érvénytelen kuponoknál hibaüzenet, és nincs kedvezmény', async () => {
    const termek = await k.alkatreszMentese({ ar: 10000, keszlet: 10 });
    const most = Date.now();
    await kuponMentese({ kod: 'NINCSAKTIV', aktiv: false });
    await kuponMentese({ kod: 'LEJART', ervenyesIg: new Date(most - NAP) });
    await kuponMentese({ kod: 'KESOBB', ervenyesTol: new Date(most + NAP) });
    await kuponMentese({ kod: 'ELFOGYOTT', maxFelhasznalas: 2, felhasznalva: 2 });
    await kuponMentese({ kod: 'NAGYKOSAR', minRendeles: 50000 });

    const vendeg = k.kliens();
    const varhato = {
        NEMLETEZIK: /nem létezik/,
        NINCSAKTIV: /nem létezik/,
        LEJART: /lejárt/,
        KESOBB: /még nem érvényes/,
        ELFOGYOTT: /már felhasználták/,
        NAGYKOSAR: /50\s000 Ft feletti/,
    };
    for (const kod in varhato) {
        const valasz = await vendeg.post('/kosar', { tetelek: [tetel(termek)], kuponKod: kod });
        assert.match(valasz.adat.kuponHiba, varhato[kod], kod);
        assert.equal(valasz.adat.kupon, null, kod);
        assert.equal(valasz.adat.osszegek.kedvezmeny, 0, kod);
    }
});

test('rendelés kuponnal: a kedvezmény bekerül a rendelésbe, a kupon felhasználása nő', async () => {
    const termek = await k.alkatreszMentese({ ar: 50000, keszlet: 10 });
    await kuponMentese({ kod: 'OTEZER', tipus: 'osszeg', ertek: 5000 });

    const valasz = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'otezer' }));
    assert.equal(valasz.status, 201);

    const rendeles = await RendelesModel.findOne();
    assert.equal(rendeles.kupon.kod, 'OTEZER');
    assert.equal(rendeles.osszegek.kedvezmeny, 5000);
    assert.equal(rendeles.osszegek.vegosszeg, 50000 - 5000 + 2490 + 590);
    assert.equal((await KuponModel.findOne({ kod: 'OTEZER' })).felhasznalva, 1);

    // a vevő is látja a kupont a visszaigazolásban
    const nezet = await k.kliens().get('/rendelesek/' + valasz.adat.rendelesSzam + '?kulcs=' + valasz.adat.kulcs);
    assert.deepEqual(nezet.adat.rendeles.kupon, { kod: 'OTEZER' });
});

test('rendelés érvénytelen kuponnal nem megy át (a vevő ne fizessen többet a vártnál)', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const valasz = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'NINCSILYEN' }));
    assert.equal(valasz.status, 400);
    assert.match(valasz.adat.hiba, /kuponkód/);
    assert.equal(await RendelesModel.countDocuments(), 0);
});

test('egyszer használható kupon: a második rendelés elutasítva, a készlet nem fogy', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    await kuponMentese({ kod: 'EGYSZER', maxFelhasznalas: 1 });

    const elso = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'EGYSZER' }));
    assert.equal(elso.status, 201);
    const masodik = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'EGYSZER' }));
    assert.equal(masodik.status, 400);
    assert.match(masodik.adat.hiba, /már felhasználták/);
    assert.equal(await RendelesModel.countDocuments(), 1);
});

test('párhuzamos rendelés az utolsó kuponra: pontosan egy sikerül', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    await kuponMentese({ kod: 'UTOLSO', maxFelhasznalas: 1 });

    const eredmenyek = await Promise.all([
        k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'UTOLSO' })),
        k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'UTOLSO' })),
    ]);
    const statuszok = [eredmenyek[0].status, eredmenyek[1].status].sort();
    assert.deepEqual(statuszok, [201, 409]);
    assert.equal((await KuponModel.findOne({ kod: 'UTOLSO' })).felhasznalva, 1);

    // a sikertelen rendelés lefoglalt készlete visszakerült
    const alkatresz = await require('../../models/Alkatresz').findById(termek._id);
    assert.equal(alkatresz.keszlet, 4);
});

test('lemondáskor a kupon felhasználása (egyszer) visszakerül', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    await kuponMentese({ kod: 'VISSZA', maxFelhasznalas: 1 });

    await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'VISSZA' }));
    const rendeles = await RendelesModel.findOne();
    const admin = await k.bejelentkezve('admin');
    await admin.patch('/admin/rendelesek/' + rendeles._id, { statusz: 'lemondva' });

    const kupon = await KuponModel.findOne({ kod: 'VISSZA' });
    assert.equal(kupon.felhasznalva, 0, 'újra felhasználható');

    // egy újabb rendelés már beválthatja
    const ujra = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)], { kuponKod: 'VISSZA' }));
    assert.equal(ujra.status, 201);
});
