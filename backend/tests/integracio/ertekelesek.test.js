// Termékértékelések: csak vásárló írhat, admin hagyja jóvá, az átlag a terméknél.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const AlkatreszModel = require('../../models/Alkatresz');
const ErtekelesModel = require('../../models/Ertekeles');
const RendelesModel = require('../../models/Rendeles');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));

// A vevő (bejelentkezett kliens) megrendeli a terméket, és a rendelés teljesítve lesz.
// A felulir-ral a rendelés adatai módosíthatók (pl. vendégként, más e-mail címmel).
const megvasarolja = async (vevo, termek, { statusz = 'teljesitve', felulir = {} } = {}) => {
    const valasz = await vevo.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }], felulir));
    assert.equal(valasz.status, 201);
    const rendeles = await RendelesModel.findOne().sort({ createdAt: -1 });
    await RendelesModel.updateOne({ _id: rendeles._id }, { $set: { statusz: statusz } });
};

const ertekeles = (kliens, termek, adatok = {}) => {
    return kliens.post('/alkatreszek/' + termek._id + '/ertekelesek', { csillag: 5, szoveg: 'Nagyon jó termék, ajánlom!', ...adatok });
};

test('csak az értékelhet, aki megvette és átvette a terméket', async () => {
    const termek = await k.alkatreszMentese();

    // vendég
    assert.equal((await ertekeles(k.kliens(), termek)).status, 401);

    // bejelentkezett, de nem vette meg
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const nemVette = await ertekeles(vasarlo, termek);
    assert.equal(nemVette.status, 403);
    assert.match(nemVette.adat.hiba, /megvásárolta/);

    // megrendelte, de még nem teljesült
    await megvasarolja(vasarlo, termek, { statusz: 'feladva' });
    assert.equal((await ertekeles(vasarlo, termek)).status, 403);
    let adatlap = await vasarlo.get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(adatlap.adat.irhat, false);

    // teljesített rendelés után már írhat
    await megvasarolja(vasarlo, termek);
    adatlap = await vasarlo.get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(adatlap.adat.irhat, true);
    const jo = await ertekeles(vasarlo, termek);
    assert.equal(jo.status, 201);
    assert.equal(jo.adat.ertekeles.statusz, 'fuggo');
});

test('vendégként, ugyanazzal az e-mail címmel leadott rendelés is számít', async () => {
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');

    const vendegAdatok = { vevo: { nev: 'Teszt Elek', email: vasarlo.user.email, telefon: '+36 30 111 2222' } };
    await megvasarolja(k.kliens(), termek, { felulir: vendegAdatok });
    assert.equal((await ertekeles(vasarlo, termek)).status, 201);

    // más e-mail címmel nem
    const masik = await k.bejelentkezve('felhasznalo');
    assert.equal((await ertekeles(masik, termek)).status, 403);
});

test('jóváhagyás előtt nem látszik; jóváhagyás után megjelenik, és az átlag frissül', async () => {
    const termek = await k.alkatreszMentese();
    const anna = await k.bejelentkezve('felhasznalo');
    const bela = await k.bejelentkezve('felhasznalo');
    const admin = await k.bejelentkezve('admin');
    await megvasarolja(anna, termek);
    await megvasarolja(bela, termek);
    await ertekeles(anna, termek, { csillag: 5 });
    await ertekeles(bela, termek, { csillag: 4, szoveg: 'Jó, de a szerelés nehéz volt.' });
    await varakozas();

    // az admin e-mailt kap az új értékelésekről
    const ertesitesek = k.levelek.filter((level) => level.targy.startsWith('Új értékelés vár jóváhagyásra'));
    assert.equal(ertesitesek.length, 2);
    assert.deepEqual(ertesitesek[0].cimzett, [admin.user.email]);

    let nyilvanos = await k.kliens().get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(nyilvanos.adat.ertekelesek.length, 0);
    assert.equal(nyilvanos.adat.darab, 0);
    assert.equal(nyilvanos.adat.atlag, null);

    // a saját, még függő értékelését a vevő látja
    const sajat = await anna.get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(sajat.adat.sajat.statusz, 'fuggo');

    const lista = await admin.get('/admin/ertekelesek');
    assert.equal(lista.adat.ertekelesek.length, 2);
    assert.equal(lista.adat.szamok.fuggo, 2);
    assert.equal(lista.adat.ertekelesek[0].alkatresz.nev, termek.nev);

    for (const elem of lista.adat.ertekelesek) {
        const valasz = await admin.patch('/admin/ertekelesek/' + elem._id, { statusz: 'jovahagyva' });
        assert.equal(valasz.status, 200);
    }

    nyilvanos = await k.kliens().get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(nyilvanos.adat.ertekelesek.length, 2);
    assert.equal(nyilvanos.adat.darab, 2);
    assert.equal(nyilvanos.adat.atlag, 4.5);
    assert.deepEqual(nyilvanos.adat.eloszlas.map((sor) => sor.db), [1, 1, 0, 0, 0]);
    // a név rövidítve jelenik meg, a felhasználó adatai nem kerülnek ki
    assert.equal(nyilvanos.adat.ertekelesek[0].nev, 'Teszt f.');
    assert.equal(nyilvanos.adat.ertekelesek[0].felhasznalo, undefined);

    // a termék adatlapján és a listában is ott az átlag
    const adatlap = await k.kliens().get('/alkatreszek/' + termek._id);
    assert.equal(adatlap.adat.alkatresz.ertekelesAtlag, 4.5);
    assert.equal(adatlap.adat.alkatresz.ertekelesSzam, 2);
});

test('módosítás után újra jóváhagyásra vár, és addig kikerül az átlagból', async () => {
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await megvasarolja(vasarlo, termek);
    const elso = await ertekeles(vasarlo, termek, { csillag: 2 });

    const admin = await k.bejelentkezve('admin');
    await admin.patch('/admin/ertekelesek/' + elso.adat.ertekeles._id, { statusz: 'jovahagyva' });
    let alkatresz = await AlkatreszModel.findById(termek._id);
    assert.equal(alkatresz.ertekelesAtlag, 2);

    const modositas = await ertekeles(vasarlo, termek, { csillag: 5, szoveg: 'Mégis nagyon elégedett vagyok.' });
    assert.equal(modositas.status, 200);
    assert.equal(modositas.adat.ertekeles.statusz, 'fuggo');
    assert.equal(await ErtekelesModel.countDocuments(), 1, 'nem lett belőle két értékelés');

    alkatresz = await AlkatreszModel.findById(termek._id);
    assert.equal(alkatresz.ertekelesSzam, 0);
    assert.equal(alkatresz.ertekelesAtlag, null);

    // a saját értékelését törölheti is
    const torles = await vasarlo.delete('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(torles.status, 200);
    assert.equal(await ErtekelesModel.countDocuments(), 0);
});

test('hibás értékelés: csillag 1–5 között, a szöveg legalább 10 karakter', async () => {
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await megvasarolja(vasarlo, termek);

    assert.equal((await ertekeles(vasarlo, termek, { csillag: 0 })).status, 400);
    assert.equal((await ertekeles(vasarlo, termek, { csillag: 6 })).status, 400);
    assert.equal((await ertekeles(vasarlo, termek, { csillag: 3.5 })).status, 400);
    const rovid = await ertekeles(vasarlo, termek, { szoveg: 'Jó.' });
    assert.equal(rovid.status, 400);
    assert.match(rovid.adat.hiba, /10 karakter/);
    assert.equal((await ertekeles(vasarlo, termek, { szoveg: 'x'.repeat(1001) })).status, 400);
    assert.equal(await ErtekelesModel.countDocuments(), 0);
});

test('admin: elutasítás és törlés; elutasított értékelés nem számít az átlagba', async () => {
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await megvasarolja(vasarlo, termek);
    const valasz = await ertekeles(vasarlo, termek, { csillag: 1, szoveg: 'Ez egy sértő vélemény lenne.' });
    const id = valasz.adat.ertekeles._id;

    const admin = await k.bejelentkezve('admin');
    assert.equal((await admin.patch('/admin/ertekelesek/' + id, { statusz: 'valami' })).status, 400);
    assert.equal((await admin.patch('/admin/ertekelesek/' + id, { statusz: 'elutasitva' })).status, 200);

    const elutasitottak = await admin.get('/admin/ertekelesek?statusz=elutasitva');
    assert.equal(elutasitottak.adat.ertekelesek.length, 1);
    assert.equal(elutasitottak.adat.szamok.fuggo, 0);

    const nyilvanos = await k.kliens().get('/alkatreszek/' + termek._id + '/ertekelesek');
    assert.equal(nyilvanos.adat.ertekelesek.length, 0);

    assert.equal((await admin.delete('/admin/ertekelesek/' + id)).status, 200);
    assert.equal((await admin.delete('/admin/ertekelesek/' + id)).status, 404);
});

test('fiók törlésekor az értékelései is törlődnek, és az átlag újraszámolódik', async () => {
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await megvasarolja(vasarlo, termek);
    const valasz = await ertekeles(vasarlo, termek);

    const admin = await k.bejelentkezve('admin');
    await admin.patch('/admin/ertekelesek/' + valasz.adat.ertekeles._id, { statusz: 'jovahagyva' });
    assert.equal((await AlkatreszModel.findById(termek._id)).ertekelesSzam, 1);

    const torles = await vasarlo.delete('/auth/profil', { jelszo: 'tesztjelszo123' });
    assert.equal(torles.status, 200);
    assert.equal(await ErtekelesModel.countDocuments(), 0);
    assert.equal((await AlkatreszModel.findById(termek._id)).ertekelesSzam, 0);
});
