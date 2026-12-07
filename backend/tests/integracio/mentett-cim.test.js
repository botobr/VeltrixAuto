// Mentett címek: a bejelentkezett vevő kérésére a pénztári adatok megmaradnak a következő rendeléshez.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const FelhasznaloModel = require('../../models/Felhasznalo');
const TelephelyModel = require('../../models/Telephely');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

const rendeles = async (kliens, felulir = {}) => {
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    return kliens.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }], felulir));
};

test('kérésre elmenti a telefonszámot és a címeket, a profilban visszakapja', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const valasz = await rendeles(vasarlo, {
        cimMentese: true,
        szamlazasiCim: { nev: 'Nagy Kft.', adoszam: '12345678-1-12', iranyitoszam: '1111', varos: 'Budapest', cim: 'Fő utca 1.' },
    });
    assert.equal(valasz.status, 201);

    const profil = await vasarlo.get('/auth/profil');
    const mentett = profil.adat.felhasznalo.mentettCim;
    assert.equal(mentett.telefon, '+36 30 111 2222');
    assert.equal(mentett.szallitasiCim.varos, 'Budapest');
    assert.equal(mentett.szallitasiCim.cim, 'Fő utca 1.');
    assert.equal(mentett.szamlazasiCim.nev, 'Nagy Kft.');
    assert.equal(mentett.szamlazasiCim.adoszam, '12345678-1-12');
});

test('kérés nélkül, vagy vendégként nem ment semmit', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await rendeles(vasarlo);
    assert.equal((await FelhasznaloModel.findById(vasarlo.user._id)).mentettCim, null);

    // vendégként a cimMentese nem csinál semmit (és nem is hibázik)
    const vendeg = await rendeles(k.kliens(), { cimMentese: true });
    assert.equal(vendeg.status, 201);
});

test('személyes átvételnél a korábban mentett szállítási cím megmarad', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await rendeles(vasarlo, { cimMentese: true });

    const telephely = await TelephelyModel.create({ nev: 'Veltrix Budaörs', varos: 'Budaörs', cim: 'Fő út 1.', megye: 'Pest' });
    const masodik = await rendeles(vasarlo, {
        cimMentese: true, szallitasiMod: 'szemelyes', fizetesiMod: 'helyszinen', szallitasiCim: undefined, telephely: String(telephely._id),
        szamlazasiCim: { nev: 'Új Név', iranyitoszam: '2040', varos: 'Budaörs', cim: 'Kossuth u. 2.' },
    });
    assert.equal(masodik.status, 201);

    const mentett = (await FelhasznaloModel.findById(vasarlo.user._id)).mentettCim;
    assert.equal(mentett.szallitasiCim.varos, 'Budapest', 'a régi szállítási cím megmaradt');
    assert.equal(mentett.szamlazasiCim.nev, 'Új Név', 'a számlázási cím frissült');
});

test('hibás rendelésnél nem ment; a mentett címek törölhetők', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const hibas = await rendeles(vasarlo, { cimMentese: true, aszf: false });
    assert.equal(hibas.status, 400);
    assert.equal((await FelhasznaloModel.findById(vasarlo.user._id)).mentettCim, null);

    await rendeles(vasarlo, { cimMentese: true });
    const torles = await vasarlo.delete('/fiok/cim');
    assert.equal(torles.status, 200);
    assert.equal(torles.adat.felhasznalo.mentettCim, null);
    assert.equal((await k.kliens().delete('/fiok/cim')).status, 401);
});
