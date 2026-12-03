const express = require('express');
const mongoose = require('mongoose');
const AlkatreszModel = require('../models/Alkatresz');
const ErtekelesModel = require('../models/Ertekeles');
const FelhasznaloModel = require('../models/Felhasznalo');
const { ERTEKELES_STATUSZOK } = require('../models/Ertekeles');
const { bejelentkezesSzukseges, jogSzukseges, munkamenetJoga } = require('../middlewares/authMiddleware');
const korlatozo = require('../utils/rateLimit');
const { idSlugbol } = require('../utils/slug');
const {
    csillagEloszlas, ertekelesEllenorzese, ertekelesOsszesites, ertekelesValasz, megvette, nevRovidites, ujErtekelesErtesites,
} = require('../utils/ertekelesek');

const router = express.Router();

const ertekelesLimit = korlatozo({ ablakMs: 60 * 60 * 1000, max: 20, uzenet: 'Túl sok értékelés. Próbáld újra később.' });

// a termék betöltése az URL-ből (id vagy slug); a rejtett terméket csak a munkatárs látja
const termekBetoltese = async (req, res) => {
    const id = idSlugbol(req.params.id);
    let alkatresz = null;
    if (id) {
        alkatresz = await AlkatreszModel.findById(id).select('nev gyarto lathato ertekelesAtlag ertekelesSzam');
    }
    if (!alkatresz || (!alkatresz.lathato && !munkamenetJoga(req, 'kezelofelulet'))) {
        res.status(404).json({ hiba: 'A termék nem található!' });
        return null;
    }
    return alkatresz;
};

// ---------- Nyilvános ----------

// egy termék jóváhagyott értékelései, és ha be van jelentkezve, a saját értékelése
router.get('/alkatreszek/:id/ertekelesek', async (req, res) => {
    const alkatresz = await termekBetoltese(req, res);
    if (!alkatresz) {
        return;
    }

    const ertekelesek = await ErtekelesModel.find({ alkatresz: alkatresz._id, statusz: 'jovahagyva' })
        .sort({ createdAt: -1 })
        .limit(100);

    const valasz = {
        ertekelesek: ertekelesek.map(ertekelesValasz),
        atlag: alkatresz.ertekelesAtlag,
        darab: alkatresz.ertekelesSzam,
        eloszlas: await csillagEloszlas(alkatresz._id),
        bejelentkezve: false,
        irhat: false,
        sajat: null,
    };

    if (req.session && req.session.userId) {
        const felhasznalo = await FelhasznaloModel.findById(req.session.userId).select('email');
        if (felhasznalo) {
            valasz.bejelentkezve = true;
            valasz.irhat = await megvette(felhasznalo, alkatresz._id);
            const sajat = await ErtekelesModel.findOne({ alkatresz: alkatresz._id, felhasznalo: felhasznalo._id });
            if (sajat) {
                valasz.sajat = ertekelesValasz(sajat);
            }
        }
    }

    return res.status(200).json(valasz);
});

// saját értékelés írása vagy módosítása (módosítás után újra jóvá kell hagyni)
router.post('/alkatreszek/:id/ertekelesek', bejelentkezesSzukseges, ertekelesLimit, async (req, res) => {
    const alkatresz = await termekBetoltese(req, res);
    if (!alkatresz) {
        return;
    }

    const felhasznalo = await FelhasznaloModel.findById(req.session.userId).select('nev email');
    if (!(await megvette(felhasznalo, alkatresz._id))) {
        return res.status(403).json({ hiba: 'Csak az értékelheti a terméket, aki megvásárolta és már átvette.' });
    }

    const { adatok, hibak } = ertekelesEllenorzese(req.body);
    if (hibak.length > 0) {
        return res.status(400).json({ hiba: hibak[0], hibak: hibak });
    }

    let ertekeles = await ErtekelesModel.findOne({ alkatresz: alkatresz._id, felhasznalo: felhasznalo._id });
    let uj = false;
    if (ertekeles) {
        ertekeles.csillag = adatok.csillag;
        ertekeles.szoveg = adatok.szoveg;
        ertekeles.nev = nevRovidites(felhasznalo.nev);
        ertekeles.statusz = 'fuggo';
        await ertekeles.save();
    } else {
        uj = true;
        ertekeles = await ErtekelesModel.create({
            alkatresz: alkatresz._id,
            felhasznalo: felhasznalo._id,
            nev: nevRovidites(felhasznalo.nev),
            csillag: adatok.csillag,
            szoveg: adatok.szoveg,
        });
    }

    // ha korábban jóvá volt hagyva, most kikerül az átlagból, amíg újra jóvá nem hagyják
    await ertekelesOsszesites(alkatresz._id);
    ujErtekelesErtesites(ertekeles, alkatresz);

    return res.status(uj ? 201 : 200).json({
        uzenet: 'Köszönjük! Az értékelésed jóváhagyás után jelenik meg.',
        ertekeles: ertekelesValasz(ertekeles),
    });
});

// saját értékelés törlése
router.delete('/alkatreszek/:id/ertekelesek', bejelentkezesSzukseges, async (req, res) => {
    const alkatresz = await termekBetoltese(req, res);
    if (!alkatresz) {
        return;
    }
    const torolt = await ErtekelesModel.findOneAndDelete({ alkatresz: alkatresz._id, felhasznalo: req.session.userId });
    if (!torolt) {
        return res.status(404).json({ hiba: 'Ehhez a termékhez nincs értékelésed.' });
    }
    await ertekelesOsszesites(alkatresz._id);
    return res.status(200).json({ uzenet: 'Az értékelésedet töröltük.' });
});

// ---------- Admin ----------

router.use('/admin/ertekelesek', jogSzukseges('ertekelesKezeles'));

const ervenyesId = (req, res, next) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ hiba: 'Az értékelés nem található.' });
    }
    return next();
};

// értékelések státusz szerint (alapból a jóváhagyásra várók), és hány van az egyes státuszokban
router.get('/admin/ertekelesek', async (req, res) => {
    let statusz = 'fuggo';
    if (Object.hasOwn(ERTEKELES_STATUSZOK, req.query.statusz)) {
        statusz = req.query.statusz;
    }

    const ertekelesek = await ErtekelesModel.find({ statusz: statusz })
        .sort({ updatedAt: -1 })
        .limit(200)
        .populate('alkatresz', 'nev gyarto')
        .populate('felhasznalo', 'nev email');

    const szamok = {};
    for (const kulcs in ERTEKELES_STATUSZOK) {
        szamok[kulcs] = await ErtekelesModel.countDocuments({ statusz: kulcs });
    }

    return res.status(200).json({ ertekelesek: ertekelesek, szamok: szamok, statusz: statusz });
});

// jóváhagyás vagy elutasítás
router.patch('/admin/ertekelesek/:id', ervenyesId, async (req, res) => {
    const statusz = req.body ? req.body.statusz : null;
    if (statusz !== 'jovahagyva' && statusz !== 'elutasitva') {
        return res.status(400).json({ hiba: 'Az értékelést jóvá lehet hagyni vagy el lehet utasítani.' });
    }

    const ertekeles = await ErtekelesModel.findByIdAndUpdate(req.params.id, { $set: { statusz: statusz } }, { returnDocument: 'after' })
        .populate('alkatresz', 'nev gyarto')
        .populate('felhasznalo', 'nev email');
    if (!ertekeles) {
        return res.status(404).json({ hiba: 'Az értékelés nem található.' });
    }

    // ha közben törölték a terméket, nincs mit újraszámolni
    if (ertekeles.alkatresz) {
        await ertekelesOsszesites(ertekeles.alkatresz._id);
    }
    return res.status(200).json({ ertekeles: ertekeles });
});

// értékelés törlése
router.delete('/admin/ertekelesek/:id', ervenyesId, async (req, res) => {
    const ertekeles = await ErtekelesModel.findByIdAndDelete(req.params.id);
    if (!ertekeles) {
        return res.status(404).json({ hiba: 'Az értékelés nem található.' });
    }
    await ertekelesOsszesites(ertekeles.alkatresz);
    return res.status(200).json({ uzenet: 'Értékelés törölve.' });
});

module.exports = router;
