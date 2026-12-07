// A rendelésekkel kapcsolatos közös műveletek: e-mailek, fizetés rögzítése,
// lemondás (készlet visszaadása, visszatérítés, számla sztornó) és számlázás.
// A rendelés útvonalai és az időzített takarítás is ezeket használja.

const AlkatreszModel = require('../models/Alkatresz');
const RendelesModel = require('../models/Rendeles');
const FelhasznaloModel = require('../models/Felhasznalo');
const { emailKuldes, oldalUrl } = require('./email');
const fizetes = require('./fizetes');
const szamlazas = require('./szamlazas');
const { ujraKaphatoErtesites } = require('./keszletErtesitesek');
const { kuponVisszaadasa } = require('./kuponok');
const { FIZETESI_MODOK, SZALLITASI_MODOK } = require('./webshop');

const szamFormatum = new Intl.NumberFormat('hu-HU');

// pl. 12 990 Ft
const ft = (ertek) => szamFormatum.format(ertek) + ' Ft';

const rendelesLink = (rendeles, kulcs) => {
    return oldalUrl() + '/rendeles/' + encodeURIComponent(rendeles.rendelesSzam) + '?kulcs=' + kulcs;
};

// a rendelés tételei szövegként az e-mailekhez
const tetelekSzoveg = (rendeles) => {
    const sorok = [];
    for (const tetel of rendeles.tetelek) {
        sorok.push('  ' + tetel.mennyiseg + ' × ' + tetel.nev + ' (' + tetel.cikkszam + ') – ' + ft(tetel.egysegar * tetel.mennyiseg));
    }
    if (rendeles.osszegek.kedvezmeny > 0) {
        sorok.push('  Kedvezmény (' + rendeles.kupon.kod + '): -' + ft(rendeles.osszegek.kedvezmeny));
    }
    sorok.push('  Szállítás: ' + ft(rendeles.osszegek.szallitas));
    if (rendeles.osszegek.kezelesiDij) {
        sorok.push('  Kezelési díj: ' + ft(rendeles.osszegek.kezelesiDij));
    }
    sorok.push('  Végösszeg: ' + ft(rendeles.osszegek.vegosszeg));
    return sorok.join('\n');
};

// a választható futárszolgálatok
const FUTAROK = ['GLS', 'MPL (Magyar Posta)', 'DPD', 'Foxpost', 'Express One', 'Sameday', 'Egyéb'];
const CSOMAGSZAM_MINTA = /^[A-Za-z0-9-]{4,40}$/;

// a csomagkövetés adatainak ellenőrzése (amit az admin megad)
const csomagkovetesEllenorzese = (nyers) => {
    const adat = nyers || {};
    const hibak = [];

    let futar = '';
    if (typeof adat.futar === 'string') {
        futar = adat.futar.trim();
    }
    if (!FUTAROK.includes(futar)) {
        hibak.push('Válassz futárszolgálatot.');
    }

    let csomagszam = '';
    if (typeof adat.csomagszam === 'string') {
        csomagszam = adat.csomagszam.replace(/\s/g, '');
    }
    if (!CSOMAGSZAM_MINTA.test(csomagszam)) {
        hibak.push('A csomagszám 4–40 karakter lehet (betű, szám, kötőjel).');
    }

    // a követési link nem kötelező, de ha van, csak https:// cím lehet (pl. javascript: link ne kerülhessen a vevő elé)
    let link = '';
    if (typeof adat.link === 'string') {
        link = adat.link.trim();
    }
    if (link) {
        let jo = false;
        try {
            jo = new URL(link).protocol === 'https:' && link.length <= 500;
        } catch {
            jo = false;
        }
        if (!jo) {
            hibak.push('A követési link https:// kezdetű webcím legyen.');
        }
    }

    return { adatok: { futar: futar, csomagszam: csomagszam, link: link }, hibak: hibak };
};

const atutalasiInfo = (rendeles) => {
    if (!process.env.BANKSZAMLASZAM) {
        return 'Az utalási adatokat külön e-mailben küldjük el.';
    }
    let szamla = process.env.BANKSZAMLASZAM;
    if (process.env.BANKSZAMLA_KEDVEZMENYEZETT) {
        szamla = szamla + ' (' + process.env.BANKSZAMLA_KEDVEZMENYEZETT + ')';
    }
    return 'Kérjük, utald át a végösszeget: ' + szamla + ', közlemény: ' + rendeles.rendelesSzam;
};

// e-mail a vevőnek
const vevoErtesites = (rendeles, kulcs, targy, bevezeto) => {
    const sorok = [
        'Kedves ' + rendeles.vevo.nev + '!',
        '',
        bevezeto,
        '',
        tetelekSzoveg(rendeles),
        '',
        'Szállítás: ' + SZALLITASI_MODOK[rendeles.szallitas.mod].nev,
        'Fizetés: ' + FIZETESI_MODOK[rendeles.fizetes.mod].nev,
    ];
    // ha már van csomagszám, azt is beleírjuk
    const kovetes = rendeles.szallitas.kovetes;
    if (kovetes && kovetes.csomagszam) {
        sorok.push('Csomagszám: ' + kovetes.csomagszam + ' (' + kovetes.futar + ')');
        if (kovetes.link) {
            sorok.push('Csomagkövetés: ' + kovetes.link);
        }
    }
    // átutalásnál beleírjuk az utalási adatokat is
    if (rendeles.fizetes.mod === 'atutalas' && rendeles.fizetes.statusz === 'fuggo' && rendeles.statusz !== 'lemondva') {
        sorok.push('');
        sorok.push(atutalasiInfo(rendeles));
    }
    sorok.push('');
    sorok.push('A rendelésed állapota: ' + rendelesLink(rendeles, kulcs));

    return emailKuldes({
        cimzett: rendeles.vevo.email,
        targy: targy + ' – ' + rendeles.rendelesSzam,
        szoveg: sorok.join('\n'),
    });
};

// kinek szólnak a bolt értesítései (az ERTESITESI_EMAIL címek, vagy az adminok)
const boltCimzettek = async () => {
    if (process.env.ERTESITESI_EMAIL) {
        return process.env.ERTESITESI_EMAIL.split(',').map((cim) => cim.trim());
    }
    const adminok = await FelhasznaloModel.find({ statusz: 'admin' }).select('email');
    return adminok.map((admin) => admin.email);
};

// e-mail a boltnak az új rendelésről
const boltErtesites = async (rendeles) => {
    const cimzettek = await boltCimzettek();

    let megjegyzes = '';
    if (rendeles.vevoMegjegyzes) {
        megjegyzes = 'Megjegyzés: ' + rendeles.vevoMegjegyzes;
    }

    const sorok = [
        'Vevő: ' + rendeles.vevo.nev + ', ' + rendeles.vevo.email + ', ' + rendeles.vevo.telefon,
        '',
        tetelekSzoveg(rendeles),
        '',
        'Szállítás: ' + SZALLITASI_MODOK[rendeles.szallitas.mod].nev + ' · Fizetés: ' + FIZETESI_MODOK[rendeles.fizetes.mod].nev,
        megjegyzes,
        '',
        'Kezelés: ' + oldalUrl() + '/admin?lap=rendelesek',
    ];

    return emailKuldes({
        cimzett: cimzettek,
        valaszCim: rendeles.vevo.email,
        targy: 'Új webshop rendelés: ' + rendeles.rendelesSzam + ' (' + ft(rendeles.osszegek.vegosszeg) + ')',
        szoveg: sorok.join('\n'),
    });
};

// esemény hozzáadása a rendelés történetéhez
const esemeny = (rendeles, statusz, megjegyzes = '') => {
    rendeles.esemenyek.push({ statusz: statusz, idopont: new Date(), megjegyzes: megjegyzes });
};

// Lemondáskor visszaadjuk a készletet, de csak egyszer!
// Az updateOne-nal jelöljük meg, így ha kétszer hívják, másodszorra már nem csinál semmit.
const keszletVisszaadasa = async (rendeles) => {
    const jelolve = await RendelesModel.updateOne(
        { _id: rendeles._id, keszletVisszaadva: false },
        { $set: { keszletVisszaadva: true } },
    );
    if (jelolve.modifiedCount === 0) {
        return;
    }

    for (const tetel of rendeles.tetelek) {
        await AlkatreszModel.updateOne(
            { _id: tetel.alkatresz },
            { $inc: { keszlet: tetel.mennyiseg, eladottDb: -tetel.mennyiseg } },
        );
    }
    rendeles.keszletVisszaadva = true;

    // ha egy elfogyott termék így újra kapható lett, szólunk a várakozóknak (a háttérben)
    ujraKaphatoErtesites(rendeles.tetelek.map((tetel) => tetel.alkatresz));
};

// A fizetés rögzítése (a rendelést még el kell menteni utána).
// Ha a rendelés fizetésre várt, akkor mostantól "új" (lehet összekészíteni).
const fizetveJelolese = (rendeles, megjegyzes) => {
    rendeles.fizetes.statusz = 'fizetve';
    rendeles.fizetes.fizetveEkkor = new Date();
    if (rendeles.statusz === 'fizetesre_var') {
        rendeles.statusz = 'uj';
    }
    esemeny(rendeles, rendeles.statusz, megjegyzes);
};

// Számla kiállítása egy kifizetett rendeléshez (ha a számlázás be van állítva).
// Hibát nem dob: ha nem sikerül, a hibát elmentjük, és az adminban újra lehet próbálni.
const szamlaKeszitese = async (rendeles) => {
    if (!szamlazas.beallitva()) {
        return;
    }
    if (rendeles.fizetes.statusz !== 'fizetve' || rendeles.szamla.id) {
        return;
    }

    // Megjelöljük, hogy épp készül a számla. Ha közben egy másik kérés is ide jutna
    // (pl. a Stripe kétszer küldi a visszajelzést), az már nem talál ilyen rendelést, így nem lesz két számla.
    const jelolve = await RendelesModel.updateOne(
        { _id: rendeles._id, 'szamla.id': null, 'szamla.folyamatban': { $ne: true } },
        { $set: { 'szamla.folyamatban': true } },
    );
    if (jelolve.modifiedCount === 0) {
        return;
    }

    try {
        const szamla = await szamlazas.szamlaKiallitasa(rendeles);
        rendeles.szamla.id = szamla.id;
        rendeles.szamla.szam = szamla.szam;
        rendeles.szamla.kiallitva = new Date();
        rendeles.szamla.hiba = null;
        esemeny(rendeles, rendeles.statusz, 'Számla kiállítva: ' + szamla.szam);
    } catch (error) {
        console.error('Számla kiállítása sikertelen (' + rendeles.rendelesSzam + '): ' + error.message);
        rendeles.szamla.hiba = error.message;
    }
    await rendeles.save();

    // a jelzést külön kell visszaállítani, mert a memóriában lévő rendelésben ez végig false volt,
    // így a save() nem írná ki
    await RendelesModel.updateOne({ _id: rendeles._id }, { $set: { 'szamla.folyamatban': false } });
};

// Lemondott rendelés számlájának sztornózása. Hibát nem dob, a hibát elmentjük.
const szamlaSztornozasa = async (rendeles) => {
    if (!rendeles.szamla.id || rendeles.szamla.sztornozva || !szamlazas.beallitva()) {
        return;
    }
    try {
        const sztorno = await szamlazas.szamlaSztornozasa(rendeles.szamla.id, rendeles.vevo.email);
        rendeles.szamla.sztornozva = new Date();
        rendeles.szamla.sztornoId = sztorno.id;
        rendeles.szamla.sztornoSzam = sztorno.szam;
        rendeles.szamla.hiba = null;
    } catch (error) {
        console.error('Számla sztornózása sikertelen (' + rendeles.rendelesSzam + '): ' + error.message);
        rendeles.szamla.hiba = 'A sztornó számla nem készült el: ' + error.message;
    }
    await rendeles.save();
};

// Rendelés lemondása:
// 1. ha kártyával már kifizették, a Stripe-on visszautaljuk az összeget
//    (ha ez nem sikerül, hibát dob, és a rendelés NEM lesz lemondva)
// 2. ha még nem fizették ki, a nyitott Stripe fizetési oldalt lezárjuk (fizetesLezarasa)
// 3. lemondott státusz, készlet visszaadása
// 4. ha volt számla, sztornózzuk
// Ha a fizetési oldal már amúgy is lejárt (pl. a Stripe jelezte), a fizetesLezarasa legyen false.
const lemondas = async (rendeles, megjegyzes, { fizetesLezarasa = true } = {}) => {
    const kartyavalFizetve = rendeles.fizetes.mod === 'kartya' && rendeles.fizetes.statusz === 'fizetve';
    const marVisszateritve = rendeles.fizetes.visszaterites && rendeles.fizetes.visszaterites.id;
    if (kartyavalFizetve && !marVisszateritve) {
        const visszaterites = await fizetes.visszaterites(rendeles.fizetes.munkamenetId);
        rendeles.fizetes.visszaterites = { id: visszaterites.id, osszeg: visszaterites.osszeg, ekkor: new Date() };
        megjegyzes = megjegyzes + ' A kártyás fizetés összegét visszatérítettük.';
    }

    // Ha még nem fizetett, lezárjuk a fizetési oldalt. Ha ez nem sikerül, attól még lemondjuk:
    // egy később mégis beérkező fizetést a webhook automatikusan visszatérít.
    const fizetesreVar = rendeles.fizetes.mod === 'kartya' && rendeles.fizetes.statusz !== 'fizetve' && rendeles.fizetes.munkamenetId;
    if (fizetesLezarasa && fizetesreVar) {
        try {
            await fizetes.munkamenetLezarasa(rendeles.fizetes.munkamenetId);
        } catch (error) {
            console.error('A fizetési oldal lezárása nem sikerült (' + rendeles.rendelesSzam + '): ' + error.message);
        }
    }

    rendeles.statusz = 'lemondva';
    esemeny(rendeles, 'lemondva', megjegyzes);
    await rendeles.save();
    await keszletVisszaadasa(rendeles);
    await rendelesKuponVisszaadasa(rendeles);
    await szamlaSztornozasa(rendeles);
};

// a lemondott rendelés kuponja újra felhasználható (csak egyszer adjuk vissza)
const rendelesKuponVisszaadasa = async (rendeles) => {
    if (!rendeles.kupon || !rendeles.kupon.kod) {
        return;
    }
    const jelolve = await RendelesModel.updateOne(
        { _id: rendeles._id, 'kupon.visszaadva': false },
        { $set: { 'kupon.visszaadva': true } },
    );
    if (jelolve.modifiedCount === 1) {
        await kuponVisszaadasa(rendeles.kupon.kod);
        rendeles.kupon.visszaadva = true;
    }
};

// a vevőnek szóló szöveg lemondás után (a fizetéstől függ)
const lemondasSzovege = (rendeles, ok) => {
    let szoveg = ok;
    if (rendeles.fizetes.visszaterites && rendeles.fizetes.visszaterites.id) {
        szoveg += ' A kártyás fizetés összegét visszatérítettük, néhány munkanapon belül megjelenik a számládon.';
    } else if (rendeles.fizetes.statusz === 'fizetve') {
        szoveg += ' A befizetett összeget hamarosan visszautaljuk, erről külön értesítünk.';
    }
    return szoveg;
};

// e-mail a boltnak, ha a vevő maga mondta le a rendelést
const vevoiLemondasErtesites = async (rendeles, ok) => {
    try {
        const sorok = [
            'A vevő lemondta a rendelést: ' + rendeles.rendelesSzam,
            'Vevő: ' + rendeles.vevo.nev + ', ' + rendeles.vevo.email,
        ];
        if (ok) {
            sorok.push('Indoklás: ' + ok);
        }
        sorok.push('');
        sorok.push(tetelekSzoveg(rendeles));
        sorok.push('');
        sorok.push('A készlet visszakerült. Részletek: ' + oldalUrl() + '/admin?lap=rendelesek');
        await emailKuldes({
            cimzett: await boltCimzettek(),
            targy: 'Lemondott rendelés: ' + rendeles.rendelesSzam,
            szoveg: sorok.join('\n'),
        });
    } catch (error) {
        console.error('Bolt értesítése sikertelen: ' + error.message);
    }
};

module.exports = {
    vevoiLemondasErtesites,
    FUTAROK,
    csomagkovetesEllenorzese,
    ft,
    esemeny,
    vevoErtesites,
    boltErtesites,
    keszletVisszaadasa,
    fizetveJelolese,
    szamlaKeszitese,
    lemondas,
    lemondasSzovege,
};
