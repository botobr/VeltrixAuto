const express = require('express');
const mongoose = require('mongoose');
const KuponModel = require('../models/Kupon');
const { jogSzukseges } = require('../middlewares/authMiddleware');
const { kuponUrlapEllenorzese } = require('../utils/kuponok');

const router = express.Router();

// kuponok kezelése az adminban (csak az admin)
router.use('/admin/kuponok', jogSzukseges('kuponKezeles'));

const ervenyesId = (req, res, next) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ hiba: 'A kupon nem található.' });
    }
    return next();
};

// kuponok listája (a legújabb elöl)
router.get('/admin/kuponok', async (req, res) => {
    const kuponok = await KuponModel.find().sort({ createdAt: -1 });
    return res.status(200).json({ kuponok: kuponok });
});

// új kupon
router.post('/admin/kuponok', async (req, res) => {
    const { adatok, hibak } = kuponUrlapEllenorzese(req.body);
    if (hibak.length > 0) {
        return res.status(400).json({ hiba: hibak[0], hibak: hibak });
    }

    const marVan = await KuponModel.exists({ kod: adatok.kod });
    if (marVan) {
        return res.status(409).json({ hiba: 'Ilyen kódú kupon már van.' });
    }

    const kupon = await KuponModel.create(adatok);
    return res.status(201).json({ uzenet: 'Kupon létrehozva.', kupon: kupon });
});

// kupon be- vagy kikapcsolása
router.patch('/admin/kuponok/:id', ervenyesId, async (req, res) => {
    const adatok = req.body || {};
    if (typeof adatok.aktiv !== 'boolean') {
        return res.status(400).json({ hiba: 'Csak a kupon be- vagy kikapcsolása módosítható.' });
    }
    const kupon = await KuponModel.findByIdAndUpdate(req.params.id, { $set: { aktiv: adatok.aktiv } }, { returnDocument: 'after' });
    if (!kupon) {
        return res.status(404).json({ hiba: 'A kupon nem található.' });
    }
    return res.status(200).json({ kupon: kupon });
});

// kupon törlése (a régi rendelésekben a kód megmarad)
router.delete('/admin/kuponok/:id', ervenyesId, async (req, res) => {
    const kupon = await KuponModel.findByIdAndDelete(req.params.id);
    if (!kupon) {
        return res.status(404).json({ hiba: 'A kupon nem található.' });
    }
    return res.status(200).json({ uzenet: 'Kupon törölve.' });
});

module.exports = router;
