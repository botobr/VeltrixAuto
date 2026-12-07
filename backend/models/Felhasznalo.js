const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { SZEREPKOROK } = require('../utils/jogosultsagok');

const mentettKeresesSchema = new mongoose.Schema(
    {
        nev: { type: String, required: true, trim: true, maxlength: 80 },
        // a szűrő beállításai (ugyanúgy, ahogy az /api/autok kapja)
        parameterek: { type: Map, of: String, default: {} },
        ertesites: { type: Boolean, default: true },
        utolsoMegtekintes: { type: Date, default: Date.now },
    },
    { timestamps: true },
);

// a pénztárban legutóbb használt cím (hogy legközelebb ne kelljen újra beírni)
const cimSchema = new mongoose.Schema(
    {
        nev: { type: String, trim: true, maxlength: 120, default: '' },
        adoszam: { type: String, trim: true, maxlength: 20, default: '' },
        iranyitoszam: { type: String, trim: true, maxlength: 10, default: '' },
        varos: { type: String, trim: true, maxlength: 60, default: '' },
        cim: { type: String, trim: true, maxlength: 160, default: '' },
    },
    { _id: false },
);

const felhasznaloSchema = new mongoose.Schema(
    {
        nev: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        jelszo: {
            type: String,
            required: true,
            minlength: 6,
        },
        // a régi fiókoknál nem volt e-mail megerősítés, ezért alapból true
        emailHitelesitve: { type: Boolean, default: true },
        emailHitelesitoTokenHash: { type: String, default: null, select: false },
        emailHitelesitoLejarat: { type: Date, default: null, select: false },
        jelszoVisszaallitoTokenHash: { type: String, default: null, select: false },
        jelszoVisszaallitoLejarat: { type: Date, default: null, select: false },
        statusz: {
            type: String,
            required: true,
            enum: SZEREPKOROK,
            default: 'felhasznalo',
        },
        kedvencek: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'auto' }],
            default: [],
        },
        // kérjen-e e-mailt, ha egy kedvenc autójának csökken az ára
        arErtesites: { type: Boolean, default: true },
        mentettKeresesek: {
            type: [mentettKeresesSchema],
            default: [],
        },
        // mentett pénztári adatok (a vevő kérésére, a fiókban törölhető)
        mentettCim: {
            type: new mongoose.Schema(
                {
                    telefon: { type: String, trim: true, maxlength: 40, default: '' },
                    szallitasiCim: { type: cimSchema, default: null },
                    szamlazasiCim: { type: cimSchema, default: null },
                },
                { _id: false },
            ),
            default: null,
        },
    },
    { timestamps: true },
);

// mentés előtt titkosítjuk a jelszót, ha változott
felhasznaloSchema.pre('save', async function () {
    if (!this.isModified('jelszo')) {
        return;
    }

    this.jelszo = await bcrypt.hash(this.jelszo, 12);
});

// bejelentkezésnél ezzel nézzük meg, hogy jó-e a jelszó
felhasznaloSchema.methods.jelszoEgyezik = function (jelszo) {
    return bcrypt.compare(jelszo, this.jelszo);
};

const FelhasznaloModel = mongoose.model('user', felhasznaloSchema);

module.exports = FelhasznaloModel;
module.exports.SZEREPKOROK = SZEREPKOROK;
