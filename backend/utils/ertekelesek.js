const AlkatreszModel = require('../models/Alkatresz');
const ErtekelesModel = require('../models/Ertekeles');
const FelhasznaloModel = require('../models/Felhasznalo');
const RendelesModel = require('../models/Rendeles');
const { emailKuldes, oldalUrl } = require('./email');

const MIN_SZOVEG = 10;
const MAX_SZOVEG = 1000;

// A név rövidítve jelenik meg, pl. "Kovács Bence" -> "Kovács B."
// (egy szavas névnél marad az egész)
const nevRovidites = (nev) => {
    const reszek = String(nev || '').trim().split(/\s+/);
    if (reszek[0] === '') {
        return 'Vásárló';
    }
    if (reszek.length === 1) {
        return reszek[0];
    }
    return reszek[0] + ' ' + reszek[1].charAt(0) + '.';
};

// a beküldött értékelés ellenőrzése
const ertekelesEllenorzese = (nyers) => {
    const adat = nyers || {};
    const hibak = [];

    const csillag = Number(adat.csillag);
    if (!Number.isInteger(csillag) || csillag < 1 || csillag > 5) {
        hibak.push('Válassz 1 és 5 csillag között.');
    }

    let szoveg = '';
    if (typeof adat.szoveg === 'string') {
        szoveg = adat.szoveg.trim();
    }
    if (szoveg.length < MIN_SZOVEG) {
        hibak.push('A vélemény legalább ' + MIN_SZOVEG + ' karakter legyen.');
    }
    if (szoveg.length > MAX_SZOVEG) {
        hibak.push('A vélemény legfeljebb ' + MAX_SZOVEG + ' karakter lehet.');
    }

    return { adatok: { csillag: csillag, szoveg: szoveg }, hibak: hibak };
};

// Megvette-e a felhasználó a terméket? Csak a teljesített (átvett) rendelés számít.
// A vendégként, de ugyanazzal az e-mail címmel leadott rendelést is elfogadjuk.
const megvette = async (felhasznalo, alkatreszId) => {
    const vasarlas = await RendelesModel.exists({
        statusz: 'teljesitve',
        'tetelek.alkatresz': alkatreszId,
        $or: [{ felhasznalo: felhasznalo._id }, { 'vevo.email': felhasznalo.email }],
    });
    return Boolean(vasarlas);
};

// a jóváhagyott értékelések átlagának és számának újraszámolása a terméknél
const ertekelesOsszesites = async (alkatreszId) => {
    const ertekelesek = await ErtekelesModel.find({ alkatresz: alkatreszId, statusz: 'jovahagyva' }).select('csillag');

    let osszeg = 0;
    for (const ertekeles of ertekelesek) {
        osszeg = osszeg + ertekeles.csillag;
    }

    let atlag = null;
    if (ertekelesek.length > 0) {
        // egy tizedesre kerekítve
        atlag = Math.round((osszeg / ertekelesek.length) * 10) / 10;
    }

    await AlkatreszModel.updateOne(
        { _id: alkatreszId },
        { $set: { ertekelesAtlag: atlag, ertekelesSzam: ertekelesek.length } },
    );
    return { atlag: atlag, darab: ertekelesek.length };
};

// hány értékelés van csillagonként (5-től 1-ig), a termékoldal kis diagramjához
const csillagEloszlas = async (alkatreszId) => {
    const ertekelesek = await ErtekelesModel.find({ alkatresz: alkatreszId, statusz: 'jovahagyva' }).select('csillag');
    const eloszlas = [];
    for (let csillag = 5; csillag >= 1; csillag--) {
        let db = 0;
        for (const ertekeles of ertekelesek) {
            if (ertekeles.csillag === csillag) {
                db++;
            }
        }
        eloszlas.push({ csillag: csillag, db: db });
    }
    return eloszlas;
};

// egy értékelés a nyilvános oldalra (a felhasználó azonosítója nélkül)
const ertekelesValasz = (ertekeles) => {
    return {
        _id: ertekeles._id,
        nev: ertekeles.nev,
        csillag: ertekeles.csillag,
        szoveg: ertekeles.szoveg,
        statusz: ertekeles.statusz,
        createdAt: ertekeles.createdAt,
        updatedAt: ertekeles.updatedAt,
    };
};

// e-mail a boltnak, hogy új értékelés vár jóváhagyásra (az ERTESITESI_EMAIL címekre, vagy az adminoknak)
const ujErtekelesErtesites = async (ertekeles, alkatresz) => {
    try {
        let cimzettek = [];
        if (process.env.ERTESITESI_EMAIL) {
            cimzettek = process.env.ERTESITESI_EMAIL.split(',').map((cim) => cim.trim());
        } else {
            const adminok = await FelhasznaloModel.find({ statusz: 'admin' }).select('email');
            cimzettek = adminok.map((admin) => admin.email);
        }
        if (cimzettek.length === 0) {
            return;
        }

        const sorok = [
            'Termék: ' + alkatresz.gyarto + ' ' + alkatresz.nev,
            'Értékelés: ' + ertekeles.csillag + '/5 – ' + ertekeles.nev,
            '',
            ertekeles.szoveg,
            '',
            'Jóváhagyás: ' + oldalUrl() + '/admin?lap=ertekelesek',
        ];
        await emailKuldes({
            cimzett: cimzettek,
            targy: 'Új értékelés vár jóváhagyásra: ' + alkatresz.nev,
            szoveg: sorok.join('\n'),
        });
    } catch (error) {
        console.error('Értékelés értesítés sikertelen: ' + error.message);
    }
};

// Ha egy felhasználót törölnek, az értékeléseit is töröljük, és újraszámoljuk az érintett termékeket.
const felhasznaloErtekeleseinekTorlese = async (felhasznaloId) => {
    const ertekelesek = await ErtekelesModel.find({ felhasznalo: felhasznaloId }).select('alkatresz');
    await ErtekelesModel.deleteMany({ felhasznalo: felhasznaloId });
    for (const ertekeles of ertekelesek) {
        await ertekelesOsszesites(ertekeles.alkatresz);
    }
};

module.exports = {
    MIN_SZOVEG,
    MAX_SZOVEG,
    nevRovidites,
    ertekelesEllenorzese,
    megvette,
    ertekelesOsszesites,
    csillagEloszlas,
    ertekelesValasz,
    ujErtekelesErtesites,
    felhasznaloErtekeleseinekTorlese,
};
