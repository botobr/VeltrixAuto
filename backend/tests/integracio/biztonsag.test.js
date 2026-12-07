// Biztonsági tesztek: támadási kísérletek az API ellen.
// NoSQL-injekció, XSS, hozzáférés más adataihoz, mezők „becsempészése”, túl nagy kérések,
// kéréskorlátozás, biztonsági fejlécek és sütik.
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const AlkatreszModel = require('../../models/Alkatresz');
const ErtekelesModel = require('../../models/Ertekeles');
const FelhasznaloModel = require('../../models/Felhasznalo');
const KuponModel = require('../../models/Kupon');
const RendelesModel = require('../../models/Rendeles');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);
beforeEach(k.uritas);

// nyers kérés (fejlécekkel együtt kell a válasz)
const nyers = (metodus, utvonal, { torzs, fejlecek = {} } = {}) => {
    const beallitas = { method: metodus, headers: { ...fejlecek } };
    if (torzs !== undefined) {
        beallitas.headers['Content-Type'] = 'application/json';
        beallitas.body = typeof torzs === 'string' ? torzs : JSON.stringify(torzs);
    }
    return fetch(k.url() + utvonal, beallitas);
};

const rendelesLeadasa = async (kliens, felulir = {}) => {
    const termek = await k.alkatreszMentese({ ar: 10000, keszlet: 5 });
    const valasz = await kliens.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }], felulir));
    assert.equal(valasz.status, 201);
    return { ...valasz.adat, termek: termek };
};

// ---------- NoSQL-injekció ----------

test('NoSQL-injekció a belépésnél: operátoros e-mail és jelszó nem enged be', async () => {
    await k.bejelentkezve('admin');
    const valasz = await k.kliens().post('/auth/bejelentkezes', { email: { $ne: null }, jelszo: { $ne: null } });
    assert.ok([400, 401].includes(valasz.status), 'kapott: ' + valasz.status);
    assert.equal(valasz.adat.felhasznalo, undefined);

    const regex = await k.kliens().post('/auth/bejelentkezes', { email: { $regex: '.*' }, jelszo: 'barmi12345' });
    assert.ok([400, 401].includes(regex.status));
});

test('NoSQL-injekció a jelszó-visszaállításnál és az e-mail megerősítésnél', async () => {
    const admin = await k.bejelentkezve('admin');
    // token helyett operátor: nem állíthat be új jelszót senkinek
    const visszaallitas = await k.kliens().post('/auth/jelszo-visszaallitas', { token: { $ne: null }, jelszo: 'tamado-jelszo-1' });
    assert.equal(visszaallitas.status, 400);
    const belepes = await k.kliens().post('/auth/bejelentkezes', { email: admin.user.email, jelszo: 'tamado-jelszo-1' });
    assert.notEqual(belepes.status, 200);

    assert.equal((await k.kliens().post('/auth/email-megerosites', { token: { $gt: '' } })).status, 400);

    // e-mail cím helyett operátor: nem megy ki levél senkinek
    k.levelek.length = 0;
    await k.kliens().post('/auth/elfelejtett-jelszo', { email: { $ne: null } });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(k.levelek.length, 0);
});

test('NoSQL-injekció a webshopban: kosár, kupon, rendelés', async () => {
    const termek = await k.alkatreszMentese({ ar: 10000, keszlet: 5 });
    await KuponModel.create({ kod: 'TITKOS50', tipus: 'szazalek', ertek: 50, aktiv: false });

    // operátoros termékazonosító: nem kerül be más termék, és nincs 500-as hiba
    const kosar = await k.kliens().post('/kosar', { tetelek: [{ id: { $ne: null }, mennyiseg: 1 }], szallitasiMod: 'futar', fizetesiMod: 'utanvet' });
    assert.ok(kosar.status < 500, 'kapott: ' + kosar.status);
    if (kosar.status === 200) {
        assert.equal(kosar.adat.tetelek.length, 0);
    }

    // operátoros kuponkód: nem talál meg egy (kikapcsolt) kupont sem
    const kupon = await k.kliens().post('/kosar', { tetelek: [{ id: String(termek._id), mennyiseg: 1 }], kuponKod: { $ne: null } });
    assert.equal(kupon.status, 200);
    assert.equal(kupon.adat.kupon, null);
    assert.equal(kupon.adat.osszegek.kedvezmeny, 0);

    // operátoros telephely / kulcs a rendelésnél
    const rendeles = await k.kliens().post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }], {
        szallitasiMod: 'szemelyes', fizetesiMod: 'helyszinen', szallitasiCim: undefined, telephely: { $ne: null },
    }));
    assert.equal(rendeles.status, 400);
});

test('NoSQL-injekció és regex a lekérdezésekben: nincs hiba, és nem ad vissza rejtett adatot', async () => {
    await k.autoMentese({ marka: 'Toyota' });
    await k.autoMentese({ marka: 'Rejtett', lathato: false });

    // az Express 5 a [$ne] alakú paramétereket nem alakítja objektummá
    const operatoros = await k.kliens().get('/autok?marka[$ne]=x&lathato=false');
    assert.equal(operatoros.status, 200);
    assert.ok(!operatoros.adat.autok.some((auto) => auto.marka === 'Rejtett'));

    // a keresőszó reguláris kifejezésként sem okoz hibát vagy lassulást (a speciális jeleket levédjük)
    const kezdet = Date.now();
    const regex = await k.kliens().get('/autok?q=' + encodeURIComponent('(a+)+$ .* [') + '&marka=' + encodeURIComponent('.*'));
    assert.equal(regex.status, 200);
    assert.equal(regex.adat.autok.length, 0);
    assert.ok(Date.now() - kezdet < 2000);

    const alkatresz = await k.kliens().get('/alkatreszek?q=' + encodeURIComponent('.*') + '&gyarto=' + encodeURIComponent('.*'));
    assert.equal(alkatresz.status, 200);
    assert.equal(alkatresz.adat.alkatreszek.length, 0);
});

// ---------- XSS ----------

test('XSS: a vélemény szövegét változatlanul, JSON-ként tároljuk és adjuk vissza (a kiírás biztonságát a Cypress teszt nézi)', async () => {
    const tamadas = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const termek = await k.alkatreszMentese();
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await vasarlo.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }]));
    await RendelesModel.updateOne({}, { $set: { statusz: 'teljesitve' } });

    const valasz = await vasarlo.post('/alkatreszek/' + termek._id + '/ertekelesek', { csillag: 5, szoveg: tamadas });
    assert.equal(valasz.status, 201);
    await ErtekelesModel.updateOne({}, { $set: { statusz: 'jovahagyva' } });

    const lista = await nyers('GET', '/api/alkatreszek/' + termek._id + '/ertekelesek');
    assert.match(lista.headers.get('content-type'), /application\/json/);
    assert.equal(lista.headers.get('x-content-type-options'), 'nosniff');
    // az API semmilyen szkriptet nem futtathat (a felület a React-tel szövegként jeleníti meg)
    assert.match(lista.headers.get('content-security-policy'), /default-src 'none'/);
    const adat = await lista.json();
    assert.equal(adat.ertekelesek[0].szoveg, tamadas, 'nem alakítjuk át, a megjelenítés felel a biztonságos kiírásért');
});

// ---------- Hozzáférés más adataihoz ----------

test('más vevő rendelése: rossz vagy üres kulccsal, más fiókból, számlával sem érhető el', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    const r = await rendelesLeadasa(vasarlo);
    const szam = encodeURIComponent(r.rendelesSzam);
    const tamado = await k.bejelentkezve('felhasznalo');

    assert.equal((await k.kliens().get('/rendelesek/' + szam)).status, 404);
    assert.equal((await k.kliens().get('/rendelesek/' + szam + '?kulcs=')).status, 404);
    assert.equal((await k.kliens().get('/rendelesek/' + szam + '?kulcs=' + 'a'.repeat(r.kulcs.length))).status, 404);
    assert.equal((await k.kliens().get('/rendelesek/' + szam + '?kulcs[]=' + r.kulcs)).status, 404);
    assert.equal((await tamado.get('/rendelesek/' + szam)).status, 404);
    assert.equal((await tamado.get('/rendelesek/' + szam + '/szamla')).status, 404);
    assert.equal((await tamado.post('/rendelesek/' + szam + '/lemondas')).status, 404);

    // a saját rendelései listájában sem látja
    const sajat = await tamado.get('/fiok/rendelesek');
    assert.equal(sajat.adat.rendelesek.length, 0);

    // a jó kulccsal viszont igen, és a kulcs nem szerepel a válaszban
    const jo = await k.kliens().get('/rendelesek/' + szam + '?kulcs=' + r.kulcs);
    assert.equal(jo.status, 200);
    assert.equal(jo.adat.rendeles.hozzaferesKulcs, undefined);
    assert.equal(jo.adat.rendeles.belsoMegjegyzes, undefined);
});

test('más vevő értékelését nem törölheti, és nem módosíthatja', async () => {
    const termek = await k.alkatreszMentese();
    const anna = await k.bejelentkezve('felhasznalo');
    await anna.post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }]));
    await RendelesModel.updateOne({}, { $set: { statusz: 'teljesitve' } });
    await anna.post('/alkatreszek/' + termek._id + '/ertekelesek', { csillag: 5, szoveg: 'Anna véleménye a termékről.' });

    const tamado = await k.bejelentkezve('felhasznalo');
    assert.equal((await tamado.delete('/alkatreszek/' + termek._id + '/ertekelesek')).status, 404);
    // értékelést sem írhat (nem vette meg), így Annáét sem írhatja felül
    assert.equal((await tamado.post('/alkatreszek/' + termek._id + '/ertekelesek', { csillag: 1, szoveg: 'Felülírnám Annáét.' })).status, 403);
    assert.equal((await ErtekelesModel.findOne()).szoveg, 'Anna véleménye a termékről.');
});

// ---------- Mezők „becsempészése” (mass assignment) ----------

test('a vevő nem adhat magának szerepkört, és nem írhatja át a belső mezőket', async () => {
    const vasarlo = await k.bejelentkezve('felhasznalo');
    await vasarlo.put('/auth/profil', { nev: 'Teszt Elek', email: vasarlo.user.email, statusz: 'admin', emailHitelesitve: true });
    await vasarlo.patch('/fiok/beallitasok', { arErtesites: false, statusz: 'admin' });
    const felhasznalo = await FelhasznaloModel.findById(vasarlo.user._id);
    assert.equal(felhasznalo.statusz, 'felhasznalo');
    assert.equal(felhasznalo.nev, 'Teszt Elek');

    // az értékesítő a termék értékelési átlagát nem írhatja át
    const termek = await k.alkatreszMentese();
    const ertekesito = await k.bejelentkezve('ertekesito');
    await ertekesito.patch('/admin/alkatreszek/' + termek._id, { keszlet: 3, ertekelesAtlag: 5, ertekelesSzam: 999, eladottDb: 1000 });
    const mentett = await AlkatreszModel.findById(termek._id);
    assert.equal(mentett.keszlet, 3);
    assert.equal(mentett.ertekelesAtlag, null);
    assert.equal(mentett.ertekelesSzam, 0);
});

test('a rendelés árát, összegét és állapotát a vevő nem adhatja meg', async () => {
    const termek = await k.alkatreszMentese({ ar: 100000, keszlet: 5 });
    const valasz = await k.kliens().post('/rendelesek', k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1, egysegar: 1 }], {
        osszegek: { vegosszeg: 1 }, statusz: 'teljesitve', fizetes: { statusz: 'fizetve' }, felhasznalo: '000000000000000000000000',
    }));
    assert.equal(valasz.status, 201);
    const rendeles = await RendelesModel.findOne();
    assert.equal(rendeles.tetelek[0].egysegar, 100000);
    assert.equal(rendeles.osszegek.termekek, 100000);
    assert.equal(rendeles.statusz, 'uj');
    assert.equal(rendeles.fizetes.statusz, 'fuggo');
    assert.equal(rendeles.felhasznalo, null);
});

// ---------- Túl nagy és hibás kérések ----------

test('túl nagy, hibás vagy túl sok elemet tartalmazó kérés: érthető hiba, nem 500', async () => {
    const nagy = await nyers('POST', '/api/kosar', { torzs: JSON.stringify({ tetelek: [], szemet: 'x'.repeat(7 * 1024 * 1024) }) });
    assert.equal(nagy.status, 413);

    const hibasJson = await nyers('POST', '/api/auth/bejelentkezes', { torzs: '{"email": "a@b.hu", "jelszo": ' });
    assert.equal(hibasJson.status, 400);
    const hibaAdat = await hibasJson.json();
    assert.doesNotMatch(JSON.stringify(hibaAdat), /SyntaxError|at JSON|node_modules/, 'nem árul el belső részleteket');

    // 1000 tétel: legfeljebb 30-at veszünk figyelembe, darabonként legfeljebb 99-et
    const termek = await k.alkatreszMentese({ keszlet: 5 });
    const sok = [];
    for (let i = 0; i < 1000; i++) {
        sok.push({ id: String(termek._id), mennyiseg: 1000000 });
    }
    const kosar = await k.kliens().post('/kosar', { tetelek: sok });
    assert.equal(kosar.status, 200);
    assert.ok(kosar.adat.tetelek.length <= 30);
    assert.ok(kosar.adat.tetelek[0].mennyiseg <= 99);

    // nagyon hosszú szövegek
    const hosszu = await k.kliens().post('/erdeklodesek', {
        auto: '000000000000000000000000', nev: 'x'.repeat(10000), email: 'a@b.hu', uzenet: 'y'.repeat(100000), adatkezeles: true, kezdes: Date.now() - 10000,
    });
    assert.equal(hosszu.status, 400);
});

test('a 500-as hibánál élesben nem kerül ki a belső hibaüzenet', async () => {
    const { hibakezelo } = require('../../app');
    const valasz = { statusz: null, adat: null, headersSent: false };
    valasz.status = (kod) => {
        valasz.statusz = kod;
        return valasz;
    };
    valasz.json = (adat) => {
        valasz.adat = adat;
        return valasz;
    };

    const eredetiKornyezet = process.env.NODE_ENV;
    const eredetiNaplo = console.error;
    console.error = () => {};
    try {
        process.env.NODE_ENV = 'production';
        hibakezelo(new Error('connect ECONNREFUSED 10.0.0.5:27017 (titkos belső részlet)'), {}, valasz, () => {});
        assert.equal(valasz.statusz, 500);
        assert.doesNotMatch(valasz.adat.hiba, /ECONNREFUSED|titkos/);
    } finally {
        process.env.NODE_ENV = eredetiKornyezet;
        console.error = eredetiNaplo;
    }
});

// ---------- Kéréskorlátozás ----------

test('jelszópróbálgatás: 5 hibás belépés után a helyes jelszóval sem lehet belépni egy ideig', async () => {
    const admin = await k.bejelentkezve('admin');
    for (let i = 0; i < 5; i++) {
        await k.kliens().post('/auth/bejelentkezes', { email: admin.user.email, jelszo: 'rossz-jelszo-' + i });
    }
    const helyes = await k.kliens().post('/auth/bejelentkezes', { email: admin.user.email, jelszo: 'tesztjelszo123' });
    assert.equal(helyes.status, 429);
});

test('rendelés, regisztráció, értesítő: a sok kérés után 429 (Retry-After fejléccel)', async () => {
    const termek = await k.alkatreszMentese({ keszlet: 1000 });
    let utolso;
    for (let i = 0; i < 11; i++) {
        utolso = await nyers('POST', '/api/rendelesek', { torzs: k.rendelesTorzs([{ id: String(termek._id), mennyiseg: 1 }]) });
    }
    assert.equal(utolso.status, 429);
    assert.ok(Number(utolso.headers.get('retry-after')) > 0);

    for (let i = 0; i < 6; i++) {
        utolso = await k.kliens().post('/auth/regisztracio', { nev: 'Spam ' + i, email: 'spam' + i + '@pelda.hu', jelszo: 'spamjelszo123', adatkezeles: true });
    }
    assert.equal(utolso.status, 429);

    const elfogyott = await k.alkatreszMentese({ keszlet: 0 });
    for (let i = 0; i < 21; i++) {
        utolso = await k.kliens().post('/alkatreszek/' + elfogyott._id + '/ertesites', { email: 'spam' + i + '@pelda.hu' });
    }
    assert.equal(utolso.status, 429);
});

// ---------- Fejlécek, sütik, CORS ----------

test('biztonsági fejlécek, munkamenet süti és CORS', async () => {
    const valasz = await nyers('GET', '/api/health');
    assert.equal(valasz.headers.get('x-powered-by'), null, 'nem árulja el, hogy Express');
    assert.equal(valasz.headers.get('x-frame-options'), 'DENY');
    assert.equal(valasz.headers.get('x-content-type-options'), 'nosniff');
    assert.match(valasz.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(valasz.headers.get('set-cookie'), null, 'bejelentkezés nélkül nem kap munkamenet sütit');

    const admin = await k.bejelentkezve('admin');
    const belepes = await nyers('POST', '/api/auth/bejelentkezes', { torzs: { email: admin.user.email, jelszo: 'tesztjelszo123' } });
    const suti = belepes.headers.get('set-cookie');
    assert.match(suti, /HttpOnly/i, 'JavaScriptből nem olvasható');
    assert.match(suti, /SameSite=Lax/i, 'más oldalról indított űrlap nem viszi magával');

    // idegen oldalról érkező kérés nem kap CORS engedélyt: a válasz csak a saját frontendünket engedi
    // (sosem a támadó címét vagy a *-ot), ezért a böngésző a támadó oldalon nem adja oda a választ
    const idegen = await nyers('GET', '/api/health', { fejlecek: { Origin: 'https://tamado.example' } });
    const engedett = idegen.headers.get('access-control-allow-origin');
    assert.notEqual(engedett, 'https://tamado.example');
    assert.notEqual(engedett, '*');
    const sajat = await nyers('GET', '/api/health', { fejlecek: { Origin: 'http://localhost:5173' } });
    assert.equal(sajat.headers.get('access-control-allow-origin'), 'http://localhost:5173');
});
