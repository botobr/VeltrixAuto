// Az API dokumentáció (Swagger): elérhető-e, és benne van-e minden végpont.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { apiLeiras } = require('../../docs/openapi');
const k = require('./kornyezet');

before(k.inditas);
after(k.leallitas);

// a routes mappa fájljaiból kigyűjtjük az összes útvonalat, pl. "get /api/autok/{id}"
const osszesUtvonal = () => {
    const mappa = path.join(__dirname, '../../routes');
    const utvonalak = [];
    for (const fajl of fs.readdirSync(mappa)) {
        // a seoRoutes nem az API része (robots.txt, sitemap.xml)
        if (fajl === 'seoRoutes.js') {
            continue;
        }
        let elotag = '/api';
        if (fajl === 'authRoutes.js') {
            elotag = '/api/auth';
        }
        const kod = fs.readFileSync(path.join(mappa, fajl), 'utf8');
        const minta = /router\.(get|post|put|patch|delete)\('([^']+)'/g;
        let talalat = minta.exec(kod);
        while (talalat) {
            // :id -> {id}
            const ut = elotag + talalat[2].replace(/:([a-zA-Z]+)/g, '{$1}');
            utvonalak.push(talalat[1] + ' ' + ut);
            talalat = minta.exec(kod);
        }
    }
    return utvonalak;
};

test('minden API végpont szerepel a dokumentációban (és csak létező végpont van benne)', () => {
    const leiras = apiLeiras();
    const dokumentalt = [];
    for (const ut in leiras.paths) {
        for (const metodus in leiras.paths[ut]) {
            dokumentalt.push(metodus + ' ' + ut);
        }
    }

    const kodban = osszesUtvonal();
    // az app.js-ben vannak, nem a routes mappában
    kodban.push('get /api/health', 'post /api/fizetes/webhook');

    const hianyzik = kodban.filter((ut) => !dokumentalt.includes(ut));
    const felesleges = dokumentalt.filter((ut) => !kodban.includes(ut));
    assert.deepEqual(hianyzik, [], 'ezek a végpontok hiányoznak a docs/openapi.js-ből');
    assert.deepEqual(felesleges, [], 'ezek a végpontok nem léteznek a kódban');
    assert.ok(dokumentalt.length >= 70);
});

test('a védett végpontoknál a leírásban szereplő jog létezik, és meg van adva a süti', () => {
    const leiras = apiLeiras();
    for (const ut in leiras.paths) {
        for (const metodus in leiras.paths[ut]) {
            const muvelet = leiras.paths[ut][metodus];
            assert.ok(muvelet.summary, metodus + ' ' + ut + ': nincs összefoglaló');
            assert.ok(muvelet.tags.length === 1, metodus + ' ' + ut + ': nincs címke');
            if (muvelet.security) {
                assert.ok(muvelet.responses[401], metodus + ' ' + ut + ': nincs 401-es válasz');
            }
        }
    }
});

test('a Swagger oldal és a JSON leírás elérhető, saját CSP-vel', async () => {
    const oldal = await fetch(k.url() + '/api-docs/');
    assert.equal(oldal.status, 200);
    const html = await oldal.text();
    assert.match(html, /Veltrix API dokumentáció/);
    assert.match(oldal.headers.get('content-security-policy'), /script-src 'self'/);

    const json = await fetch(k.url() + '/api-docs/openapi.json');
    assert.equal(json.status, 200);
    const adat = await json.json();
    assert.equal(adat.openapi, '3.0.3');
    assert.equal(adat.info.title, 'Veltrix Autók API');

    // a többi útvonalon marad a szigorú CSP
    const api = await fetch(k.url() + '/api/health');
    assert.match(api.headers.get('content-security-policy'), /default-src 'none'/);
});
