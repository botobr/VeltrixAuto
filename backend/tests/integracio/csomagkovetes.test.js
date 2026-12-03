// Csomagkövetés: az admin megadja a csomagszámot, a vevő e-mailben és a rendelés oldalán látja.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const RendelesModel = require('../../models/Rendeles');
const TelephelyModel = require('../../models/Telephely');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));

// rendelés leadása (futárral, utánvéttel), visszaadja az azonosítót és a vevő kulcsát
const rendelesLeadasa = async (felulir = {}) => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const valasz = await k.kliens().post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }], felulir));
    assert.equal(valasz.status, 201);
    const rendeles = await RendelesModel.findOne({ rendelesSzam: valasz.adat.rendelesSzam });
    return { id: String(rendeles._id), szam: valasz.adat.rendelesSzam, kulcs: valasz.adat.kulcs };
};

const GLS = { futar: 'GLS', csomagszam: '12345678901', link: 'https://gls-group.com/HU/hu/csomagkovetes?match=12345678901' };

test('feladáskor megadott csomagszám: benne van a vevő levelében és a rendelés oldalán', async () => {
    const r = await rendelesLeadasa();
    const ertekesito = await k.bejelentkezve('ertekesito');
    await ertekesito.patch('/admin/rendelesek/' + r.id, { statusz: 'feldolgozas' });
    k.levelek.length = 0;

    const valasz = await ertekesito.patch('/admin/rendelesek/' + r.id, { statusz: 'feladva', csomagkovetes: { ...GLS, csomagszam: ' 1234 5678 901 ' } });
    assert.equal(valasz.status, 200);
    assert.equal(valasz.adat.rendeles.szallitas.kovetes.csomagszam, '12345678901', 'a szóközök kimaradnak');
    await varakozas();

    assert.equal(k.levelek.length, 1, 'csak a „úton van” levél megy ki, külön csomagkövetési levél nem');
    assert.ok(k.levelek[0].targy.startsWith('Rendelésed úton van'));
    assert.match(k.levelek[0].szoveg, /Csomagszám: 12345678901 \(GLS\)/);
    assert.match(k.levelek[0].szoveg, /Csomagkövetés: https:\/\/gls-group\.com/);

    const vevo = await k.kliens().get('/rendelesek/' + encodeURIComponent(r.szam) + '?kulcs=' + r.kulcs);
    assert.equal(vevo.status, 200);
    assert.deepEqual(
        { futar: vevo.adat.rendeles.szallitas.kovetes.futar, csomagszam: vevo.adat.rendeles.szallitas.kovetes.csomagszam, link: vevo.adat.rendeles.szallitas.kovetes.link },
        GLS,
    );
});

test('feladás után megadott csomagszámról külön levél megy, ugyanarról másodszor nem', async () => {
    const r = await rendelesLeadasa();
    const admin = await k.bejelentkezve('admin');
    await admin.patch('/admin/rendelesek/' + r.id, { statusz: 'feldolgozas' });
    await admin.patch('/admin/rendelesek/' + r.id, { statusz: 'feladva' });
    await varakozas();
    k.levelek.length = 0;

    await admin.patch('/admin/rendelesek/' + r.id, { csomagkovetes: { futar: 'Foxpost', csomagszam: 'FP-998877' } });
    await varakozas();
    assert.equal(k.levelek.length, 1);
    assert.ok(k.levelek[0].targy.startsWith('Csomagkövetés'));
    assert.match(k.levelek[0].szoveg, /FP-998877 \(Foxpost\)/);
    assert.doesNotMatch(k.levelek[0].szoveg, /Csomagkövetés: http/, 'link nélkül nincs link sor');

    // ugyanaz még egyszer: nincs új levél
    await admin.patch('/admin/rendelesek/' + r.id, { csomagkovetes: { futar: 'Foxpost', csomagszam: 'FP-998877' } });
    await varakozas();
    assert.equal(k.levelek.length, 1);

    // törlés
    const torles = await admin.patch('/admin/rendelesek/' + r.id, { csomagkovetes: null });
    assert.equal(torles.adat.rendeles.szallitas.kovetes, null);
});

test('feladás előtt megadott csomagszámról még nem megy levél', async () => {
    const r = await rendelesLeadasa();
    const admin = await k.bejelentkezve('admin');
    k.levelek.length = 0;
    const valasz = await admin.patch('/admin/rendelesek/' + r.id, { csomagkovetes: GLS });
    assert.equal(valasz.status, 200);
    await varakozas();
    assert.equal(k.levelek.length, 0);
});

test('hibás adatok: futár, csomagszám, nem https link; személyes átvétel és lemondott rendelés', async () => {
    const r = await rendelesLeadasa();
    const admin = await k.bejelentkezve('admin');
    const kuld = (csomagkovetes) => admin.patch('/admin/rendelesek/' + r.id, { csomagkovetes: csomagkovetes });

    assert.equal((await kuld({ futar: 'Valami Kft.', csomagszam: '123456' })).status, 400);
    assert.equal((await kuld({ futar: 'GLS', csomagszam: '12' })).status, 400);
    assert.equal((await kuld({ futar: 'GLS', csomagszam: '1234<script>' })).status, 400);
    const javascriptLink = await kuld({ futar: 'GLS', csomagszam: '123456', link: 'javascript:alert(1)' });
    assert.equal(javascriptLink.status, 400);
    assert.match(javascriptLink.adat.hiba, /https/);
    assert.equal((await kuld({ futar: 'GLS', csomagszam: '123456', link: 'http://pelda.hu/kovetes' })).status, 400);
    assert.equal((await kuld('szoveg')).status, 400);

    const telephely = await TelephelyModel.create({ nev: 'Veltrix Budaörs', varos: 'Budaörs', cim: 'Fő út 1.', megye: 'Pest' });
    const szemelyes = await rendelesLeadasa({ szallitasiMod: 'szemelyes', fizetesiMod: 'helyszinen', szallitasiCim: undefined, telephely: String(telephely._id) });
    assert.equal((await admin.patch('/admin/rendelesek/' + szemelyes.id, { csomagkovetes: GLS })).status, 400);

    await admin.patch('/admin/rendelesek/' + r.id, { statusz: 'lemondva' });
    assert.equal((await kuld(GLS)).status, 409);
});
