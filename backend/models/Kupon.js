const mongoose = require('mongoose');

// Kuponkód a webshophoz: százalékos vagy fix összegű kedvezmény a termékek árából.
const kuponSchema = new mongoose.Schema(
    {
        // a kód nagybetűvel tárolva (a vevő kis- és nagybetűvel is beírhatja)
        kod: { type: String, required: true, trim: true, uppercase: true, unique: true, maxlength: 30 },
        leiras: { type: String, trim: true, maxlength: 200, default: '' },
        // 'szazalek': az ertek százalék, 'osszeg': az ertek forint
        tipus: { type: String, enum: ['szazalek', 'osszeg'], required: true },
        ertek: { type: Number, required: true, min: 1 },
        // legalább ekkora termékösszegnél használható (0 = mindig)
        minRendeles: { type: Number, min: 0, default: 0 },
        // érvényesség (null = nincs korlát)
        ervenyesTol: { type: Date, default: null },
        ervenyesIg: { type: Date, default: null },
        // összesen hányszor használható fel (null = korlátlanul)
        maxFelhasznalas: { type: Number, min: 1, default: null },
        felhasznalva: { type: Number, min: 0, default: 0 },
        aktiv: { type: Boolean, default: true },
    },
    { timestamps: true },
);

const KuponModel = mongoose.model('kupon', kuponSchema);

module.exports = KuponModel;
