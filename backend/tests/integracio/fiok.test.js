// A felhasználói fiók: kedvencek és mentett keresések (értesítéssel).
// Ezek a végpontok csak Cypress tesztet kaptak; a kódlefedettség mérése mutatta meg, hogy backend teszt nincs hozzájuk.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const AutoModel = require('../../models/Auto');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));
const NEM_LETEZO = '000000000000000000000000';

test('bejelentkezés nélkül a fiók végpontjai 401-et adnak', async () => {
    const vendeg = k.kliens();
    assert.equal((await vendeg.get('/fiok/kedvencek')).status, 401);
    assert.equal((await vendeg.post('/fiok/kedvencek/' + NEM_LETEZO)).status, 401);
    assert.equal((await vendeg.get('/fiok/keresesek')).status, 401);
    assert.equal((await vendeg.post('/fiok/keresesek', { nev: 'BMW', parameterek: { marka: 'BMW' } })).status, 401);
});

test('kedvencek: hozzáadás kétszer is csak egyszer, a legújabb elöl, rejtett hirdetés nem látszik, törlés', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const toyota = await k.autoMentese({ marka: 'Toyota' });
    const honda = await k.autoMentese({ marka: 'Honda', modell: 'Civic' });
    const rejtett = await k.autoMentese({ marka: 'Audi', modell: 'A4', lathato: false });

    await vasarlo.post('/fiok/kedvencek/' + toyota._id);
    await vasarlo.post('/fiok/kedvencek/' + toyota._id);
    await vasarlo.post('/fiok/kedvencek/' + honda._id);
    const harmadik = await vasarlo.post('/fiok/kedvencek/' + rejtett._id);
    assert.equal(harmadik.adat.kedvencek.length, 3, 'az azonosító a listában marad');

    const lista = await vasarlo.get('/fiok/kedvencek');
    assert.deepEqual(lista.adat.autok.map((auto) => auto.marka), ['Honda', 'Toyota'], 'a rejtett hirdetés kimarad (az eladott „Elkelt” jelöléssel látszana), a legújabb elöl');

    // nem létező vagy hibás azonosító
    assert.equal((await vasarlo.post('/fiok/kedvencek/' + NEM_LETEZO)).status, 404);
    assert.equal((await vasarlo.post('/fiok/kedvencek/nem-id')).status, 404);

    const torles = await vasarlo.delete('/fiok/kedvencek/' + toyota._id);
    assert.equal(torles.status, 200);
    assert.ok(!torles.adat.kedvencek.includes(String(toyota._id)));
});

test('mentett keresés: név és legalább egy szűrő kell, a rendezést nem mentjük', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');

    assert.equal((await vasarlo.post('/fiok/keresesek', { nev: '', parameterek: { marka: 'BMW' } })).status, 400);
    assert.equal((await vasarlo.post('/fiok/keresesek', { nev: 'x'.repeat(81), parameterek: { marka: 'BMW' } })).status, 400);
    const szuroNelkul = await vasarlo.post('/fiok/keresesek', { nev: 'Minden', parameterek: { rendezes: 'arNovekvo' } });
    assert.equal(szuroNelkul.status, 400);
    assert.match(szuroNelkul.adat.hiba, /legalább egy szűrőt/);

    const jo = await vasarlo.post('/fiok/keresesek', { nev: '  Olcsó Toyota ', parameterek: { marka: 'Toyota', maxAr: '9000000', rendezes: 'arNovekvo', ismeretlen: 'x' } });
    assert.equal(jo.status, 201);
    assert.equal(jo.adat.kereses.nev, 'Olcsó Toyota');
    assert.equal(jo.adat.kereses.ertesites, true, 'alapból kér értesítést');
    assert.equal(jo.adat.kereses.parameterek.rendezes, undefined);
    assert.equal(jo.adat.kereses.parameterek.ismeretlen, undefined);
});

test('mentett keresés: találatok száma, új találatok a megnézésig, módosítás és törlés', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await k.autoMentese({ marka: 'Toyota', vetel_ar: 5000000 });
    await k.autoMentese({ marka: 'Toyota', vetel_ar: 12000000 });
    await k.autoMentese({ marka: 'Honda', modell: 'Jazz', vetel_ar: 3000000 });

    const mentes = await vasarlo.post('/fiok/keresesek', { nev: 'Toyota 10 M alatt', parameterek: { marka: 'Toyota', maxAr: '10000000' } });
    const id = mentes.adat.kereses._id;
    assert.equal(mentes.adat.kereses.talalatok, 1);
    assert.equal(mentes.adat.kereses.ujTalalatok, 0);

    // egy illő autó később érkezik
    const kesobb = new Date(Date.now() + 1000);
    await AutoModel.create({ ...k.autoUrlap({ marka: 'Toyota', vetel_ar: 6000000 }), createdAt: kesobb });
    let lista = await vasarlo.get('/fiok/keresesek');
    assert.equal(lista.adat.keresesek[0].talalatok, 2);
    assert.equal(lista.adat.keresesek[0].ujTalalatok, 1);

    // megnézte, átnevezi, kikapcsolja az értesítést
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const modositas = await vasarlo.patch('/fiok/keresesek/' + id, { megtekintve: true, nev: 'Toyoták', ertesites: false });
    assert.equal(modositas.status, 200);
    assert.equal(modositas.adat.kereses.nev, 'Toyoták');
    assert.equal(modositas.adat.kereses.ertesites, false);
    assert.equal(modositas.adat.kereses.ujTalalatok, 0);

    assert.equal((await vasarlo.patch('/fiok/keresesek/' + NEM_LETEZO, { nev: 'x' })).status, 404);
    assert.equal((await vasarlo.delete('/fiok/keresesek/' + id)).status, 200);
    assert.equal((await vasarlo.delete('/fiok/keresesek/' + id)).status, 404);
    lista = await vasarlo.get('/fiok/keresesek');
    assert.equal(lista.adat.keresesek.length, 0);
});

test('mentett keresés: legfeljebb 20 menthető', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    for (let i = 1; i <= 20; i++) {
        const valasz = await vasarlo.post('/fiok/keresesek', { nev: 'Keresés ' + i, parameterek: { marka: 'BMW' } });
        assert.equal(valasz.status, 201);
    }
    const tul = await vasarlo.post('/fiok/keresesek', { nev: 'Huszonegyedik', parameterek: { marka: 'BMW' } });
    assert.equal(tul.status, 400);
    assert.match(tul.adat.hiba, /20/);
});

test('új autónál e-mail megy annak, akinek illő mentett keresése van (és bekapcsolta)', async () => {
    const anna = await k.bejelentkezve('felhasznalo');
    const bela = await k.bejelentkezve('felhasznalo');
    const cecil = await k.bejelentkezve('felhasznalo');
    await anna.post('/fiok/keresesek', { nev: 'Toyota', parameterek: { marka: 'Toyota' } });
    await bela.post('/fiok/keresesek', { nev: 'Toyota csendben', parameterek: { marka: 'Toyota' }, ertesites: false });
    await cecil.post('/fiok/keresesek', { nev: 'Honda', parameterek: { marka: 'Honda' } });

    const ertekesito = await k.bejelentkezve('ertekesito');
    const uj = await ertekesito.post('/autok', k.autoUrlap({ marka: 'Toyota', modell: 'Yaris' }));
    assert.equal(uj.status, 201);
    await varakozas();

    const levelek = k.levelek.filter((level) => level.targy.startsWith('Új találat'));
    assert.equal(levelek.length, 1);
    assert.deepEqual(levelek[0].cimzett, [anna.user.email]);
    assert.equal(levelek[0].targy, 'Új találat: Toyota Yaris');
    assert.match(levelek[0].szoveg, /mentett keresésedre \(Toyota\)/);
});
