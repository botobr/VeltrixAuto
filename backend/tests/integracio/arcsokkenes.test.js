// Árcsökkenés: a régi ár megjelenik, és akinek kedvence az autó, e-mailt kap.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const AutoModel = require('../../models/Auto');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

// az árcsökkenés e-mailje a háttérben megy ki, ezért egy kicsit várunk rá
const varakozas = () => new Promise((resolve) => setTimeout(resolve, 200));

const arcsokkenesLevelek = () => k.levelek.filter((level) => level.targy.startsWith('Árcsökkenés'));

// az autó módosítása az adminban (a teljes űrlappal, csak az ár más)
const arModositasa = async (admin, auto, ujAr, extra = {}) => {
    const kepek = auto.kepek.map((kep) => ({ url: kep.url, publicId: kep.publicId }));
    const urlap = k.autoUrlap({ marka: auto.marka, modell: auto.modell, vetel_ar: ujAr, kepek: kepek, ...extra });
    return admin.put('/autok/' + auto._id, urlap);
};

test('árcsökkenéskor a kedvencnek jelölők e-mailt kapnak, és a régi ár látszik', async () => {
    const auto = await k.autoMentese({ marka: 'Honda', modell: 'Civic', vetel_ar: 5000000 });
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await vasarlo.post('/fiok/kedvencek/' + auto._id);
    const masik = await k.bejelentkezve('felhasznalo'); // neki nem kedvence

    const admin = await k.bejelentkezve('admin');
    const modositas = await arModositasa(admin, auto, 4500000);
    assert.equal(modositas.status, 200);
    await varakozas();

    const levelek = arcsokkenesLevelek();
    assert.equal(levelek.length, 1);
    assert.deepEqual(levelek[0].cimzett, [vasarlo.user.email]);
    assert.equal(levelek[0].targy, 'Árcsökkenés: Honda Civic');
    assert.match(levelek[0].szoveg.replace(/\s/g, ' '), /500 000 Ft-tal olcsóbb/);
    assert.ok(!levelek.some((level) => level.cimzett.includes(masik.user.email)));

    // a nyilvános adatlapon a régi ár is látszik
    const adatlap = await k.kliens().get('/autok/' + auto._id);
    assert.equal(adatlap.adat.auto.arCsokkent, true);
    assert.equal(adatlap.adat.auto.korabbiAr, 5000000);
    assert.equal(adatlap.adat.auto.vetel_ar, 4500000);
});

test('többszöri csökkenésnél a legelső ár marad a régi ár; áremeléskor megszűnik', async () => {
    const auto = await k.autoMentese({ vetel_ar: 5000000 });
    const admin = await k.bejelentkezve('admin');

    await arModositasa(admin, auto, 4800000);
    await arModositasa(admin, auto, 4600000);
    let mentett = await AutoModel.findById(auto._id);
    assert.equal(mentett.korabbiAr, 5000000);

    await arModositasa(admin, auto, 4900000);
    mentett = await AutoModel.findById(auto._id);
    assert.equal(mentett.korabbiAr, null);
    const adatlap = await k.kliens().get('/autok/' + auto._id);
    assert.equal(adatlap.adat.auto.arCsokkent, false);
    assert.equal(adatlap.adat.auto.korabbiAr, undefined);
});

test('30 napnál régebbi árcsökkenést már nem jelzünk', async () => {
    const regen = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    const auto = await k.autoMentese({ vetel_ar: 4000000, korabbiAr: 5000000, arCsokkenesDatum: regen });
    const adatlap = await k.kliens().get('/autok/' + auto._id);
    assert.equal(adatlap.adat.auto.arCsokkent, false);
});

test('aki kikapcsolta, nem kap levelet; áremelésnél és rejtett autónál senki', async () => {
    const auto = await k.autoMentese({ vetel_ar: 5000000 });
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await vasarlo.post('/fiok/kedvencek/' + auto._id);

    // kikapcsolja az értesítést
    const beallitas = await vasarlo.patch('/fiok/beallitasok', { arErtesites: false });
    assert.equal(beallitas.status, 200);
    assert.equal(beallitas.adat.felhasznalo.arErtesites, false);

    const admin = await k.bejelentkezve('admin');
    await arModositasa(admin, auto, 4000000);
    await varakozas();
    assert.equal(arcsokkenesLevelek().length, 0);

    // visszakapcsolja, de az ár most nő
    await vasarlo.patch('/fiok/beallitasok', { arErtesites: true });
    await arModositasa(admin, auto, 4200000);
    await varakozas();
    assert.equal(arcsokkenesLevelek().length, 0);

    // rejtett autónál sem megy levél (az űrlappal együtt a "látható" kapcsolót is kikapcsolja)
    await arModositasa(admin, auto, 3900000, { lathato: false });
    await varakozas();
    assert.equal(arcsokkenesLevelek().length, 0);
});

test('a beállítás csak igaz/hamis lehet, és bejelentkezés kell hozzá', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const rossz = await vasarlo.patch('/fiok/beallitasok', { arErtesites: 'igen' });
    assert.equal(rossz.status, 400);

    const vendeg = await k.kliens().patch('/fiok/beallitasok', { arErtesites: false });
    assert.equal(vendeg.status, 401);
});
