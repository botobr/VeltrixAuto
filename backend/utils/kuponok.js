// Kuponkódok: ellenőrzés, kedvezmény számítása, felhasználás és visszaadás.

const KuponModel = require('../models/Kupon');

const szamFormatum = new Intl.NumberFormat('hu-HU');
const ft = (ertek) => szamFormatum.format(ertek) + ' Ft';

// a beírt kód tisztítása (szóközök nélkül, nagybetűvel)
const kodTisztitasa = (nyers) => {
    if (typeof nyers !== 'string') {
        return '';
    }
    return nyers.trim().toUpperCase().slice(0, 30);
};

// A kedvezmény forintban (a termékek árából, a szállításból nem).
// Százalékosnál kerekítünk, fix összegnél nem lehet több, mint a termékek ára.
const kedvezmenySzamitas = (kupon, termekekOsszege) => {
    if (!kupon) {
        return 0;
    }
    let kedvezmeny;
    if (kupon.tipus === 'szazalek') {
        kedvezmeny = Math.round(termekekOsszege * kupon.ertek / 100);
    } else {
        kedvezmeny = kupon.ertek;
    }
    if (kedvezmeny > termekekOsszege) {
        kedvezmeny = termekekOsszege;
    }
    return kedvezmeny;
};

// A kupon megkeresése és ellenőrzése.
// Visszaadja: { kupon, hiba } – ha nem írtak be kódot, mindkettő null.
const kuponEllenorzese = async (nyersKod, termekekOsszege, most = new Date()) => {
    const kod = kodTisztitasa(nyersKod);
    if (!kod) {
        return { kupon: null, hiba: null };
    }

    const kupon = await KuponModel.findOne({ kod: kod });
    if (!kupon || !kupon.aktiv) {
        return { kupon: null, hiba: 'Ez a kuponkód nem létezik vagy már nem érvényes.' };
    }
    if (kupon.ervenyesTol && most < kupon.ervenyesTol) {
        return { kupon: null, hiba: 'Ez a kupon még nem érvényes.' };
    }
    if (kupon.ervenyesIg && most > kupon.ervenyesIg) {
        return { kupon: null, hiba: 'Ez a kupon lejárt.' };
    }
    if (kupon.maxFelhasznalas !== null && kupon.felhasznalva >= kupon.maxFelhasznalas) {
        return { kupon: null, hiba: 'Ezt a kupont már felhasználták.' };
    }
    if (termekekOsszege < kupon.minRendeles) {
        return { kupon: null, hiba: 'Ez a kupon ' + ft(kupon.minRendeles) + ' feletti rendelésre érvényes.' };
    }
    return { kupon: kupon, hiba: null };
};

// A kupon felhasználása rendeléskor.
// Az updateOne csak akkor növeli a számlálót, ha még van szabad felhasználás,
// így ha ketten egyszerre használják az utolsót, csak az egyiknek sikerül. Visszaadja: sikerült-e.
const kuponFelhasznalasa = async (kupon) => {
    const feltetel = { _id: kupon._id, aktiv: true };
    if (kupon.maxFelhasznalas !== null) {
        feltetel.felhasznalva = { $lt: kupon.maxFelhasznalas };
    }
    const eredmeny = await KuponModel.updateOne(feltetel, { $inc: { felhasznalva: 1 } });
    return eredmeny.modifiedCount === 1;
};

// lemondáskor (vagy ha a rendelés mégsem jött létre) a felhasználás visszaadása
const kuponVisszaadasa = async (kod) => {
    if (!kod) {
        return;
    }
    await KuponModel.updateOne({ kod: kod, felhasznalva: { $gt: 0 } }, { $inc: { felhasznalva: -1 } });
};

// ---------- Admin űrlap ellenőrzése ----------

const datumVagyNull = (ertek, hibak, cimke) => {
    if (ertek === undefined || ertek === null || ertek === '') {
        return null;
    }
    const datum = new Date(ertek);
    if (Number.isNaN(datum.getTime())) {
        hibak.push(cimke + ': érvénytelen dátum.');
        return null;
    }
    return datum;
};

const szamVagyNull = (ertek) => {
    if (ertek === undefined || ertek === null || ertek === '') {
        return null;
    }
    return Number(ertek);
};

// az admin felületről jövő új kupon ellenőrzése
const kuponUrlapEllenorzese = (nyers = {}) => {
    const hibak = [];
    const adatok = {
        kod: kodTisztitasa(nyers.kod),
        leiras: typeof nyers.leiras === 'string' ? nyers.leiras.trim().slice(0, 200) : '',
        tipus: nyers.tipus,
        ertek: szamVagyNull(nyers.ertek),
        minRendeles: szamVagyNull(nyers.minRendeles) || 0,
        ervenyesTol: datumVagyNull(nyers.ervenyesTol, hibak, 'Érvényesség kezdete'),
        ervenyesIg: datumVagyNull(nyers.ervenyesIg, hibak, 'Érvényesség vége'),
        maxFelhasznalas: szamVagyNull(nyers.maxFelhasznalas),
        aktiv: nyers.aktiv !== false,
    };

    if (!/^[A-Z0-9_-]{3,30}$/.test(adatok.kod)) {
        hibak.push('A kód 3–30 karakter legyen, csak betű, szám, - és _ jellel.');
    }
    if (adatok.tipus !== 'szazalek' && adatok.tipus !== 'osszeg') {
        hibak.push('Válaszd ki a kedvezmény típusát.');
    }
    if (!Number.isInteger(adatok.ertek) || adatok.ertek < 1) {
        hibak.push('A kedvezmény értéke pozitív egész szám legyen.');
    } else if (adatok.tipus === 'szazalek' && adatok.ertek > 90) {
        hibak.push('Százalékos kedvezmény legfeljebb 90% lehet.');
    }
    if (!Number.isInteger(adatok.minRendeles) || adatok.minRendeles < 0) {
        hibak.push('A minimális rendelési összeg nem lehet negatív.');
    }
    if (adatok.maxFelhasznalas !== null && (!Number.isInteger(adatok.maxFelhasznalas) || adatok.maxFelhasznalas < 1)) {
        hibak.push('A felhasználások száma legalább 1 legyen (vagy maradjon üresen).');
    }
    if (adatok.ervenyesTol && adatok.ervenyesIg && adatok.ervenyesTol > adatok.ervenyesIg) {
        hibak.push('Az érvényesség vége nem lehet a kezdete előtt.');
    }
    return { adatok, hibak };
};

module.exports = {
    kodTisztitasa,
    kedvezmenySzamitas,
    kuponEllenorzese,
    kuponFelhasznalasa,
    kuponVisszaadasa,
    kuponUrlapEllenorzese,
};
