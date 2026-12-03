// Terheléses teszt: hány kérést bír a szerver másodpercenként, és mennyire lassul közben.
// Indítás: npm run test:terheles   (a backend mappában)
//
// - Saját, memóriában futó adatbázist indít (az éles adatokhoz nem nyúl), és feltölti
//   300 autóval és 200 alkatrésszel.
// - A szerver külön folyamatban fut, hogy a terhelést küldő program ne lassítsa.
// - Minden végpontot 10 másodpercig terhel 20 egyszerre küldött kéréssel (autocannon).
// - Elvárás: nincs hibás válasz, és a kérések 99%-a 1 másodpercen belül megjön.
const { fork } = require('node:child_process');
const os = require('node:os');

const IDOTARTAM = 10; // másodperc végpontonként
const KAPCSOLATOK = 20; // egyszerre ennyi kérés
const MAX_P99 = 1000; // ms

// ---------- A szerver (külön folyamatban fut) ----------

const szerverInditasa = async () => {
    process.env.NODE_ENV = 'test';
    process.env.CLOUDINARY_API_CLOUD_NAME = 'teszt';
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.BILLINGO_API_KEY;
    console.info = () => {};

    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongoose = require('mongoose');
    const session = require('express-session');
    const email = require('../../utils/email');
    email.emailKuldes = async () => true;

    const appLetrehozasa = require('../../app');
    const { korlatokTorlese } = require('../../utils/rateLimit');
    const AutoModel = require('../../models/Auto');
    const AlkatreszModel = require('../../models/Alkatresz');
    const TelephelyModel = require('../../models/Telephely');

    const mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    for (const nev of mongoose.modelNames()) {
        await mongoose.model(nev).syncIndexes();
    }

    // mintaadatok
    const telephely = await TelephelyModel.create({ nev: 'Veltrix Budaörs', varos: 'Budaörs', cim: 'Fő út 1.', megye: 'Pest' });
    const markak = [['BMW', 'E46'], ['Volkswagen', 'Golf'], ['Toyota', 'Corolla'], ['Audi', 'A4'], ['Honda', 'Civic'], ['Opel', 'Astra']];
    const kep = (i) => [{ url: 'https://res.cloudinary.com/teszt/image/upload/v1/veltrix/autok/t' + i + '.jpg', publicId: 'veltrix/autok/t' + i, tipus: 'kulso' }];
    const autok = [];
    for (let i = 0; i < 300; i++) {
        const [marka, modell] = markak[i % markak.length];
        autok.push({
            marka: marka, modell: modell, evjarat: 2000 + (i % 24), vetel_ar: 1500000 + (i % 40) * 250000, kmora_allas: 20000 + i * 900,
            szin: 'Fekete', kivitel: 'Ferdehátú', uzemanyag: i % 3 === 0 ? 'Dízel' : 'Benzin', szarmazasi_hely: 'Németország',
            teljesitmeny: 90 + (i % 10) * 15, hengerur_tartalom: 1400 + (i % 6) * 200, telephely: telephely._id, kepek: kep(i),
        });
    }
    await AutoModel.insertMany(autok);

    const alkatreszek = [];
    for (let i = 0; i < 200; i++) {
        const [marka, modell] = markak[i % markak.length];
        alkatreszek.push({
            nev: 'Teszt alkatrész ' + i, cikkszam: 'TERH-' + i, gyarto: 'Gyártó ' + (i % 8), kategoria: i % 2 === 0 ? 'futomu' : 'motor',
            ar: 10000 + i * 1000, keszlet: 1000, kepek: kep(1000 + i), univerzalis: i % 10 === 0,
            kompatibilitas: [{ marka: marka, modell: modell, evjaratTol: 1998, evjaratIg: 2024 }],
        });
    }
    const mentettAlkatreszek = await AlkatreszModel.insertMany(alkatreszek);
    const egyAuto = await AutoModel.findOne({ marka: 'BMW' });

    // a kéréskorlátozók a terhelést "támadásnak" látnák, ezért folyamatosan nullázzuk őket
    setInterval(korlatokTorlese, 100);

    const server = appLetrehozasa({ munkamenetTarolo: new session.MemoryStore() }).listen(0, '127.0.0.1', () => {
        process.send({
            port: server.address().port,
            autoId: String(egyAuto._id),
            alkatreszIdk: mentettAlkatreszek.slice(0, 3).map((alkatresz) => String(alkatresz._id)),
        });
    });
};

// ---------- A terhelés (a fő folyamat) ----------

const meres = (autocannon, beallitas) => {
    return new Promise((resolve, reject) => {
        autocannon({ connections: KAPCSOLATOK, duration: IDOTARTAM, ...beallitas }, (hiba, eredmeny) => {
            if (hiba) {
                reject(hiba);
            } else {
                resolve(eredmeny);
            }
        });
    });
};

const terheles = async () => {
    const autocannon = require('autocannon');
    const szerver = fork(__filename, ['szerver'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const adatok = await new Promise((resolve) => szerver.once('message', resolve));
    const alap = 'http://127.0.0.1:' + adatok.port + '/api';

    const kosarTorzs = JSON.stringify({
        tetelek: adatok.alkatreszIdk.map((id) => ({ id: id, mennyiseg: 2 })),
        szallitasiMod: 'futar',
        fizetesiMod: 'utanvet',
    });

    const esetek = [
        { nev: 'Állapot (health)', url: alap + '/health' },
        { nev: 'Kínálat, 1. oldal', url: alap + '/autok?oldal=1&limit=12' },
        { nev: 'Kínálat szűrve (BMW, max. 5 M Ft)', url: alap + '/autok?marka=BMW&maxAr=5000000' },
        { nev: 'Autó adatlap', url: alap + '/autok/' + adatok.autoId },
        { nev: 'Webshop: „Melyik autódhoz?”', url: alap + '/alkatreszek?autoMarka=BMW&autoModell=E46&autoEvjarat=2005' },
        { nev: 'Kosár ellenőrzése (POST)', url: alap + '/kosar', method: 'POST', headers: { 'content-type': 'application/json' }, body: kosarTorzs },
    ];

    console.log('Terheléses teszt: ' + KAPCSOLATOK + ' egyidejű kapcsolat, végpontonként ' + IDOTARTAM + ' s');
    console.log('Gép: ' + os.cpus()[0].model.trim() + ' (' + os.cpus().length + ' szál), Node ' + process.version + '\n');

    const sorok = [];
    let mindJo = true;
    for (const eset of esetek) {
        const e = await meres(autocannon, eset);
        const hibas = e.errors + e.timeouts + e.non2xx;
        const jo = hibas === 0 && e.latency.p99 <= MAX_P99;
        if (!jo) {
            mindJo = false;
        }
        sorok.push('| ' + eset.nev + ' | ' + Math.round(e.requests.average) + ' | ' + e.latency.p50 + ' | ' + e.latency.p97_5 + ' | ' + e.latency.p99
            + ' | ' + e.requests.total + ' | ' + hibas + ' | ' + (jo ? 'megfelelt' : 'NEM felelt meg') + ' |');
        console.log(eset.nev + ': ' + Math.round(e.requests.average) + ' kérés/s, p99 ' + e.latency.p99 + ' ms, hibás: ' + hibas);
    }

    console.log('\n| Végpont | Kérés/s (átlag) | Válaszidő p50 (ms) | p97,5 (ms) | p99 (ms) | Összes kérés | Hibás | Eredmény |');
    console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
    for (const sor of sorok) {
        console.log(sor);
    }

    szerver.kill();
    process.exit(mindJo ? 0 : 1);
};

if (process.argv[2] === 'szerver') {
    szerverInditasa().catch((hiba) => {
        console.error(hiba);
        process.exit(1);
    });
} else {
    terheles().catch((hiba) => {
        console.error(hiba);
        process.exit(1);
    });
}
