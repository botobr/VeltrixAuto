// A vevő maga mondja le a rendelését (amíg nincs feladva), és a lemondás utáni fizetés visszatérítése.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const Stripe = require('stripe');
const AlkatreszModel = require('../../models/Alkatresz');
const KuponModel = require('../../models/Kupon');
const RendelesModel = require('../../models/Rendeles');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));

const rendelesLeadasa = async (kliens, termek, felulir = {}) => {
    const valasz = await kliens.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 2 }], felulir));
    assert.equal(valasz.status, 201);
    return valasz.adat;
};

const lemondas = (kliens, rendeles, kulcs, torzs = {}) => {
    let utvonal = '/rendelesek/' + encodeURIComponent(rendeles.rendelesSzam) + '/lemondas';
    if (kulcs !== undefined) {
        utvonal += '?kulcs=' + kulcs;
    }
    return kliens.post(utvonal, torzs);
};

test('a vevő a kulccsal lemondja: készlet és kupon visszakerül, a vevő és a bolt is e-mailt kap', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    await KuponModel.create({ kod: 'TAVASZ10', tipus: 'szazalek', ertek: 10 });
    await k.bejelentkezve('admin');
    const r = await rendelesLeadasa(k.kliens(), termek, { kuponKod: 'TAVASZ10' });
    assert.equal((await AlkatreszModel.findById(termek._id)).keszlet, 3);
    k.levelek.length = 0;

    const valasz = await lemondas(k.kliens(), r, r.kulcs, { ok: 'Mégis máshol vettem meg.' });
    assert.equal(valasz.status, 200);
    assert.equal(valasz.adat.rendeles.statusz, 'lemondva');

    assert.equal((await AlkatreszModel.findById(termek._id)).keszlet, 5, 'a készlet visszakerült');
    assert.equal((await KuponModel.findOne()).felhasznalva, 0, 'a kupon felhasználása visszajár');
    const mentett = await RendelesModel.findOne();
    assert.match(mentett.esemenyek.at(-1).megjegyzes, /A vevő lemondta\. Indoklás: Mégis máshol vettem meg\./);

    await varakozas();
    assert.ok(k.levelek.some((l) => l.targy.startsWith('Rendelésed lemondva') && l.cimzett.includes('peter@teszt.hu')));
    const bolt = k.levelek.find((l) => l.targy.startsWith('Lemondott rendelés'));
    assert.ok(bolt, 'a bolt is értesítést kap');
    assert.match(bolt.szoveg, /Indoklás: Mégis máshol vettem meg\./);

    // másodszor már nem lehet
    assert.equal((await lemondas(k.kliens(), r, r.kulcs)).status, 409);
});

test('kulcs nélkül vagy rossz kulccsal nem lehet; bejelentkezve a saját rendelése igen', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const r = await rendelesLeadasa(vasarlo, termek);

    assert.equal((await lemondas(k.kliens(), r)).status, 404);
    assert.equal((await lemondas(k.kliens(), r, 'rossz-kulcs')).status, 404);
    const masik = await k.bejelentkezve('felhasznalo');
    assert.equal((await lemondas(masik, r)).status, 404, 'más vevő nem mondhatja le');

    assert.equal((await lemondas(vasarlo, r)).status, 200, 'a saját fiókjából kulcs nélkül is');
});

test('feladott rendelést már nem mondhat le', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const r = await rendelesLeadasa(k.kliens(), termek);
    const admin = await k.bejelentkezve('admin');
    const id = (await RendelesModel.findOne())._id;
    await admin.patch('/admin/rendelesek/' + id, { statusz: 'feldolgozas' });
    await admin.patch('/admin/rendelesek/' + id, { statusz: 'feladva' });

    const valasz = await lemondas(k.kliens(), r, r.kulcs);
    assert.equal(valasz.status, 409);
    assert.match(valasz.adat.hiba, /már nem mondható le/);
    assert.equal((await AlkatreszModel.findById(termek._id)).keszlet, 3, 'a készlet nem változott');
});

test('kártyás, kifizetett rendelés: lemondáskor a Stripe visszatéríti; ha nem sikerül, nincs lemondva', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const r = await rendelesLeadasa(k.kliens(), termek);
    // kártyás fizetés, már kifizetve (a webhookot itt nem küldjük el, csak beállítjuk)
    await RendelesModel.updateOne({}, { $set: { 'fizetes.mod': 'kartya', 'fizetes.statusz': 'fizetve', 'fizetes.munkamenetId': 'cs_test_x' } });

    const eredeti = k.fizetes.visszaterites;
    k.fizetes.visszaterites = async () => {
        throw new Error('a Stripe nem érhető el');
    };
    try {
        const hibas = await lemondas(k.kliens(), r, r.kulcs);
        assert.equal(hibas.status, 502);
        assert.equal((await RendelesModel.findOne()).statusz, 'uj');
    } finally {
        k.fizetes.visszaterites = eredeti;
    }

    const jo = await lemondas(k.kliens(), r, r.kulcs);
    assert.equal(jo.status, 200);
    const mentett = await RendelesModel.findOne();
    assert.equal(mentett.statusz, 'lemondva');
    assert.ok(mentett.fizetes.visszaterites.id, 'a visszatérítés rögzítve');
});

test('fizetésre váró kártyás rendelés lemondásakor a nyitott fizetési oldal lezárul', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const r = await rendelesLeadasa(k.kliens(), termek);
    await RendelesModel.updateOne({}, { $set: { statusz: 'fizetesre_var', 'fizetes.mod': 'kartya', 'fizetes.munkamenetId': 'cs_test_nyitott' } });

    assert.equal((await lemondas(k.kliens(), r, r.kulcs)).status, 200);
    assert.deepEqual(k.lezartMunkamenetek, ['cs_test_nyitott']);
});

test('ha egy lemondott rendelésre mégis befut a fizetés, a webhook automatikusan visszatéríti', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_kamu';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_kamu';
    try {
        const termek = await k.alkatreszMentese({ keszlet: 5 });
        await rendelesLeadasa(k.kliens(), termek);
        await RendelesModel.updateOne({}, {
            $set: { statusz: 'lemondva', 'fizetes.mod': 'kartya', 'fizetes.statusz': 'fuggo', 'fizetes.munkamenetId': 'cs_test_kesoi' },
        });
        k.levelek.length = 0;

        const torzs = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_test_kesoi', payment_status: 'paid' } } });
        const alairas = Stripe.webhooks.generateTestHeaderString({ payload: torzs, secret: 'whsec_kamu' });
        const valasz = await fetch(k.url() + '/api/fizetes/webhook', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': alairas }, body: torzs,
        });
        assert.equal(valasz.status, 200);

        const mentett = await RendelesModel.findOne();
        assert.equal(mentett.statusz, 'lemondva', 'lemondva marad');
        assert.ok(mentett.fizetes.visszaterites.id, 'a beérkezett összeget visszatérítettük');
        assert.equal(mentett.szamla.szam, null, 'számla nem készül');
        await varakozas();
        assert.ok(k.levelek.some((l) => l.targy.startsWith('Fizetésed visszatérítve')));
    } finally {
        delete process.env.STRIPE_SECRET_KEY;
        delete process.env.STRIPE_WEBHOOK_SECRET;
    }
});
