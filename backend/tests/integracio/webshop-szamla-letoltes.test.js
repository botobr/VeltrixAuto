// A számla PDF letöltése (a Billingót nem hívjuk meg, kamu függvényekkel).
const assert = require('node:assert/strict');
const { after, afterEach, before, beforeEach, test } = require('node:test');
const RendelesModel = require('../../models/Rendeles');
const szamlazas = require('../../utils/szamlazas');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const eredeti = { beallitva: szamlazas.beallitva, szamlaPdf: szamlazas.szamlaPdf };
let letoltott = [];

beforeEach(() => {
    letoltott = [];
    szamlazas.beallitva = () => true;
    szamlazas.szamlaPdf = async (szamlaId) => {
        letoltott.push(szamlaId);
        return Buffer.from('%PDF-1.4 kamu szamla ' + szamlaId);
    };
});

afterEach(() => {
    szamlazas.beallitva = eredeti.beallitva;
    szamlazas.szamlaPdf = eredeti.szamlaPdf;
});

const tetel = (termek) => {
    return { id: String(termek._id), mennyiseg: 1 };
};

// rendelés, amihez már van számla
const szamlazottRendeles = async () => {
    const termek = await k.alkatreszMentese();
    const leadas = await k.kliens().post('/rendelesek', k.rendelesTorzs([tetel(termek)]));
    const rendeles = await RendelesModel.findOne();
    rendeles.szamla.id = '555';
    rendeles.szamla.szam = 'VX-2026/000555';
    await rendeles.save();
    return { rendeles: rendeles, szam: leadas.adat.rendelesSzam, kulcs: leadas.adat.kulcs };
};

// a nyers választ is látni kell (a kliens JSON-t vár), ezért itt sima fetch-et használunk
const letoltes = (utvonal, suti) => {
    const fejlecek = {};
    if (suti) {
        fejlecek.Cookie = suti;
    }
    return fetch(k.url() + '/api' + utvonal, { headers: fejlecek });
};

test('a vevő a rendelés kulcsával letöltheti a számlát PDF-ben', async () => {
    const { szam, kulcs } = await szamlazottRendeles();

    const valasz = await letoltes('/rendelesek/' + szam + '/szamla?kulcs=' + kulcs);
    assert.equal(valasz.status, 200);
    assert.equal(valasz.headers.get('content-type'), 'application/pdf');
    assert.equal(valasz.headers.get('content-disposition'), 'attachment; filename="szamla-VX-2026-000555.pdf"');
    assert.match(await valasz.text(), /^%PDF/);
    assert.deepEqual(letoltott, ['555']);
});

test('kulcs nélkül, rossz kulccsal vagy számla nélkül nem tölthető le', async () => {
    const { rendeles, szam } = await szamlazottRendeles();

    assert.equal((await letoltes('/rendelesek/' + szam + '/szamla')).status, 404);
    assert.equal((await letoltes('/rendelesek/' + szam + '/szamla?kulcs=' + '0'.repeat(48))).status, 404);

    rendeles.szamla.id = null;
    await rendeles.save();
    const admin = await k.bejelentkezve('admin');
    const valasz = await admin.get('/admin/rendelesek/' + rendeles._id + '/szamla');
    assert.equal(valasz.status, 404);
    assert.match(valasz.adat.hiba, /nincs letölthető számla/);
    assert.deepEqual(letoltott, []);
});

test('admin és értékesítő letöltheti, a sztornó számlát is', async () => {
    const { rendeles } = await szamlazottRendeles();
    rendeles.szamla.sztornoId = '556';
    rendeles.szamla.sztornoSzam = 'VX-2026/000556';
    await rendeles.save();

    const ertekesito = await k.bejelentkezve('ertekesito');
    const szamla = await ertekesito.get('/admin/rendelesek/' + rendeles._id + '/szamla');
    assert.equal(szamla.status, 200);
    const sztorno = await ertekesito.get('/admin/rendelesek/' + rendeles._id + '/szamla?sztorno=1');
    assert.equal(sztorno.status, 200);
    assert.deepEqual(letoltott, ['555', '556']);
});

test('ha a Billingo még készíti a PDF-et, 503 és érthető üzenet', async () => {
    const { szam, kulcs } = await szamlazottRendeles();
    szamlazas.szamlaPdf = async () => {
        const hiba = new Error('A számla PDF még készül, próbáld újra pár másodperc múlva.');
        hiba.keszul = true;
        throw hiba;
    };

    const valasz = await letoltes('/rendelesek/' + szam + '/szamla?kulcs=' + kulcs);
    assert.equal(valasz.status, 503);
    assert.match((await valasz.json()).hiba, /még készül/);
});
