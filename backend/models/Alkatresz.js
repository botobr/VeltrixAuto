const mongoose = require('mongoose');
const { kepSchema } = require('./Auto');
const { KATEGORIAK, egysegar } = require('../utils/webshop');

// Melyik autókra jó az alkatrész (ha nincs modell megadva, akkor a márka összes modelljére)
const kompatibilitasSchema = new mongoose.Schema(
    {
        marka: { type: String, required: true, trim: true, maxlength: 60 },
        modell: { type: String, trim: true, maxlength: 80, default: '' },
        evjaratTol: { type: Number, default: null },
        evjaratIg: { type: Number, default: null },
    },
    { _id: false },
);

const parameterSchema = new mongoose.Schema(
    {
        nev: { type: String, required: true, trim: true, maxlength: 60 },
        ertek: { type: String, required: true, trim: true, maxlength: 120 },
    },
    { _id: false },
);

const alkatreszSchema = new mongoose.Schema(
    {
        nev: { type: String, required: true, trim: true, maxlength: 140 },
        cikkszam: { type: String, required: true, trim: true, uppercase: true, maxlength: 40, unique: true },
        gyarto: { type: String, required: true, trim: true, maxlength: 60 },
        kategoria: { type: String, required: true, enum: Object.keys(KATEGORIAK), index: true },
        rovidLeiras: { type: String, trim: true, maxlength: 300, default: '' },
        leiras: { type: String, trim: true, maxlength: 8000, default: '' },

        // árak forintban
        ar: { type: Number, required: true, min: 0 },
        akciosAr: { type: Number, min: 0, default: null },
        keszlet: { type: Number, required: true, min: 0, default: 0 },
        // ennyit kell fizetni (akciós vagy sima ár), a szűréshez kell
        aktualisAr: { type: Number, default: 0 },

        kepek: { type: [kepSchema], default: [] },
        parameterek: { type: [parameterSchema], default: [] },
        univerzalis: { type: Boolean, default: false },
        kompatibilitas: { type: [kompatibilitasSchema], default: [] },

        lathato: { type: Boolean, default: true },
        kiemelt: { type: Boolean, default: false },

        // statisztika
        eladottDb: { type: Number, default: 0 },
        megtekintesek: { type: Number, default: 0 },

        // a jóváhagyott értékelések átlaga és száma (az értékelések változásakor számoljuk újra)
        ertekelesAtlag: { type: Number, default: null },
        ertekelesSzam: { type: Number, default: 0 },
    },
    { timestamps: true },
);

// mentés előtt beállítjuk az aktuális árat
alkatreszSchema.pre('validate', function () {
    // ha az akciós ár nem kisebb a sima árnál, akkor nincs akció
    if (this.akciosAr !== null && this.akciosAr >= this.ar) {
        this.akciosAr = null;
    }
    this.aktualisAr = egysegar(this);
});

alkatreszSchema.index({ lathato: 1, kategoria: 1, createdAt: -1 });
alkatreszSchema.index({ aktualisAr: 1 });
alkatreszSchema.index({ 'kompatibilitas.marka': 1 });

const AlkatreszModel = mongoose.model('alkatresz', alkatreszSchema);

module.exports = AlkatreszModel;
