const mongoose = require('mongoose');

// "Értesíts, ha újra kapható": ki kért e-mailt egy elfogyott termékről.
// Az e-mail elküldése után a feliratkozást töröljük.
const keszletErtesitesSchema = new mongoose.Schema(
    {
        alkatresz: { type: mongoose.Schema.Types.ObjectId, ref: 'alkatresz', required: true },
        email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    },
    { timestamps: true },
);

// egy e-mail címmel egy termékre csak egyszer lehet feliratkozni
keszletErtesitesSchema.index({ alkatresz: 1, email: 1 }, { unique: true });

// ha fél évig nem lesz készlet, a feliratkozás magától törlődik (ne tároljuk feleslegesen az e-mail címet)
const FEL_EV_MASODPERC = 180 * 24 * 60 * 60;
keszletErtesitesSchema.index({ createdAt: 1 }, { expireAfterSeconds: FEL_EV_MASODPERC });

const KeszletErtesitesModel = mongoose.model('keszletertesites', keszletErtesitesSchema);

module.exports = KeszletErtesitesModel;
