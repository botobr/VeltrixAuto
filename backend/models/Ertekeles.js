const mongoose = require('mongoose');

// A vevők értékelései a webshop termékeiről.
// Csak az írhat, aki megvette a terméket, és csak az admin jóváhagyása után jelenik meg.
const ERTEKELES_STATUSZOK = {
    fuggo: 'Jóváhagyásra vár',
    jovahagyva: 'Jóváhagyva',
    elutasitva: 'Elutasítva',
};

const ertekelesSchema = new mongoose.Schema(
    {
        alkatresz: { type: mongoose.Schema.Types.ObjectId, ref: 'alkatresz', required: true, index: true },
        felhasznalo: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true },
        // a megjelenő név (pl. "Kovács B."), a mentéskor számoljuk ki
        nev: { type: String, required: true, trim: true, maxlength: 80 },
        csillag: { type: Number, required: true, min: 1, max: 5 },
        szoveg: { type: String, required: true, trim: true, maxlength: 1000 },
        statusz: { type: String, enum: Object.keys(ERTEKELES_STATUSZOK), default: 'fuggo', index: true },
    },
    { timestamps: true },
);

// egy vevő egy terméket csak egyszer értékelhet (de módosíthatja)
ertekelesSchema.index({ alkatresz: 1, felhasznalo: 1 }, { unique: true });

const ErtekelesModel = mongoose.model('ertekeles', ertekelesSchema);

module.exports = ErtekelesModel;
module.exports.ERTEKELES_STATUSZOK = ERTEKELES_STATUSZOK;
