// "Értesíts, ha újra kapható": feliratkozás és az e-mail kiküldése, amikor újra van készlet.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const KeszletErtesitesModel = require('../../models/KeszletErtesites');
const RendelesModel = require('../../models/Rendeles');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

// az e-mailek a háttérben mennek ki, ezért egy kicsit várunk
const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));

const ertesitoLevelek = () => k.levelek.filter((level) => level.targy.startsWith('Újra kapható'));

const feliratkozas = (termek, email) => {
    return k.kliens().post('/alkatreszek/' + termek._id + '/ertesites', { email: email });
};

test('feliratkozás elfogyott termékre; ugyanaz a cím kétszer is csak egyszer kerül be', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 0 });

    const elso = await feliratkozas(termek, '  Anna@Pelda.HU ');
    assert.equal(elso.status, 200);
    assert.match(elso.adat.uzenet, /anna@pelda\.hu/);

    const masodik = await feliratkozas(termek, 'anna@pelda.hu');
    assert.equal(masodik.status, 200, 'nem árulja el, hogy már fel volt iratkozva');
    assert.equal(await KeszletErtesitesModel.countDocuments(), 1);
});

test('hibás kérések: rossz e-mail, kapható, rejtett vagy nem létező termék', async () => {
    const elfogyott = await k.alkatreszMentese({ keszlet: 0 });
    const kaphato = await k.alkatreszMentese({ keszlet: 3 });
    const rejtett = await k.alkatreszMentese({ keszlet: 0, lathato: false });

    assert.equal((await feliratkozas(elfogyott, 'nem-email')).status, 400);
    assert.equal((await feliratkozas(elfogyott, '')).status, 400);
    assert.equal((await feliratkozas(kaphato, 'anna@pelda.hu')).status, 409);
    assert.equal((await feliratkozas(rejtett, 'anna@pelda.hu')).status, 404);
    const nincs = await k.kliens().post('/alkatreszek/000000000000000000000000/ertesites', { email: 'anna@pelda.hu' });
    assert.equal(nincs.status, 404);
    assert.equal(await KeszletErtesitesModel.countDocuments(), 0);
});

test('készlet feltöltésekor mindenki egy levelet kap, utána a feliratkozás törlődik', async () => {
    const termek = await k.alkatreszMentese({ nev: 'Sport levegőszűrő', keszlet: 0 });
    const masik = await k.alkatreszMentese({ keszlet: 0 });
    await feliratkozas(termek, 'anna@pelda.hu');
    await feliratkozas(termek, 'bela@pelda.hu');
    await feliratkozas(masik, 'cecil@pelda.hu');

    const ertekesito = await k.bejelentkezve('ertekesito');
    const valasz = await ertekesito.patch('/admin/alkatreszek/' + termek._id, { keszlet: 5 });
    assert.equal(valasz.status, 200);
    await varakozas();

    const levelek = ertesitoLevelek();
    assert.equal(levelek.length, 2);
    const cimzettek = levelek.map((level) => level.cimzett[0]).sort();
    assert.deepEqual(cimzettek, ['anna@pelda.hu', 'bela@pelda.hu']);
    assert.equal(levelek[0].targy, 'Újra kapható: Sport levegőszűrő');
    assert.match(levelek[0].szoveg, /\/alkatreszek\/kw-sport-levegoszuro-/);

    // a másik termékre várók maradnak
    assert.equal(await KeszletErtesitesModel.countDocuments({ alkatresz: termek._id }), 0);
    assert.equal(await KeszletErtesitesModel.countDocuments({ alkatresz: masik._id }), 1);

    // újabb készletmódosításnál már nem megy levél
    await ertekesito.patch('/admin/alkatreszek/' + termek._id, { keszlet: 8 });
    await varakozas();
    assert.equal(ertesitoLevelek().length, 2);
});

test('rejtett terméknél nem megy levél, csak amikor újra látható lesz', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 0 });
    await feliratkozas(termek, 'anna@pelda.hu');

    const admin = await k.bejelentkezve('admin');
    await admin.patch('/admin/alkatreszek/' + termek._id, { lathato: false });
    await admin.patch('/admin/alkatreszek/' + termek._id, { keszlet: 2 });
    await varakozas();
    assert.equal(ertesitoLevelek().length, 0);

    await admin.patch('/admin/alkatreszek/' + termek._id, { lathato: true });
    await varakozas();
    assert.equal(ertesitoLevelek().length, 1);
});

test('lemondott rendelésnél a visszakerülő készletről is szólunk', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 1 });
    const rendeles = await k.kliens().post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }]));
    assert.equal(rendeles.status, 201);

    // most fogyott el, valaki feliratkozik rá
    assert.equal((await feliratkozas(termek, 'anna@pelda.hu')).status, 200);

    const mentett = await RendelesModel.findOne();
    const ertekesito = await k.bejelentkezve('ertekesito');
    const lemondas = await ertekesito.patch('/admin/rendelesek/' + mentett._id, { statusz: 'lemondva' });
    assert.equal(lemondas.status, 200);
    await varakozas();

    const levelek = ertesitoLevelek();
    assert.equal(levelek.length, 1);
    assert.deepEqual(levelek[0].cimzett, ['anna@pelda.hu']);
});

test('a termék törlésekor a rá várók listája is törlődik', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 0 });
    await feliratkozas(termek, 'anna@pelda.hu');

    const admin = await k.bejelentkezve('admin');
    assert.equal((await admin.delete('/admin/alkatreszek/' + termek._id)).status, 200);
    assert.equal(await KeszletErtesitesModel.countDocuments(), 0);
});
