// Lighthouse-mérés: npm run test:lighthouse
//
// 1. Éles buildet készít (dist-lighthouse mappába), ami az E2E tesztszerverhez kapcsolódik.
// 2. Elindítja az E2E tesztszervert (3601, mintaadatokkal – az éles adatbázishoz nem nyúl)
//    és a `vite preview`-t (4174).
// 3. A Google Lighthouse-szal megméri a főoldalt, a kínálatot és egy termékoldalt,
//    mobil (alapbeállítás) és asztali nézetben.
// 4. Kiírja a pontszámokat, a HTML riportokat a reports/lighthouse mappába menti.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';

const API_PORT = 3601;
const FRONTEND_PORT = 4174;
const FRONTEND = 'http://localhost:' + FRONTEND_PORT;
const MAPPA = path.dirname(fileURLToPath(import.meta.url)).replace(/^[a-z]:/, (meghajto) => meghajto.toUpperCase());
const RIPORT_MAPPA = path.join(MAPPA, 'reports', 'lighthouse');
const folyamatok = [];

const futtat = (parancs, argumentumok, beallitas = {}) => {
    const folyamat = spawn(process.execPath, [parancs, ...argumentumok], { stdio: 'inherit', ...beallitas });
    folyamatok.push(folyamat);
    return folyamat;
};

// lehet-e kapcsolódni a porthoz az adott címen
const kapcsolodik = (port, cim) => {
    return new Promise((resolve) => {
        const kapcsolat = net.connect(port, cim);
        kapcsolat.once('connect', () => {
            kapcsolat.end();
            resolve(true);
        });
        kapcsolat.once('error', () => resolve(false));
    });
};

// megvárjuk, amíg a port elérhető lesz (a Vite a localhost-ot néha csak IPv6-on nyitja meg)
const portraVar = async (port) => {
    for (let i = 0; i < 120; i++) {
        if ((await kapcsolodik(port, '127.0.0.1')) || (await kapcsolodik(port, '::1'))) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('A ' + port + '-es port nem indult el.');
};

const leallitas = () => {
    for (const folyamat of folyamatok) {
        folyamat.kill();
    }
};

const meres = async () => {
    // 1. build
    console.log('Build készítése...');
    await new Promise((resolve, reject) => {
        const build = futtat('node_modules/vite/bin/vite.js', ['build', '--outDir', 'dist-lighthouse', '--emptyOutDir', '--logLevel', 'warn'], {
            cwd: MAPPA,
            env: { ...process.env, VITE_API_URL: 'http://localhost:' + API_PORT + '/api' },
        });
        build.on('exit', (kod) => (kod === 0 ? resolve() : reject(new Error('A build nem sikerült.'))));
    });

    // 2. szerverek
    futtat(path.join(MAPPA, '..', 'backend', 'tests', 'e2e', 'szerver.js'), [], {
        cwd: path.join(MAPPA, '..', 'backend'),
        env: { ...process.env, E2E_API_PORT: String(API_PORT), E2E_FRONTEND_URL: FRONTEND },
        stdio: 'ignore',
    });
    futtat('node_modules/vite/bin/vite.js', ['preview', '--outDir', 'dist-lighthouse', '--port', String(FRONTEND_PORT), '--strictPort'], {
        cwd: MAPPA,
        env: { ...process.env, VITE_API_URL: 'http://localhost:' + API_PORT + '/api' },
        stdio: 'ignore',
    });
    await portraVar(API_PORT);
    await portraVar(FRONTEND_PORT);

    // a mintaadatok (a termék azonosítója kell)
    const valasz = await fetch('http://localhost:' + API_PORT + '/__e2e/visszaallitas', { method: 'POST' });
    const adatok = await valasz.json();

    const oldalak = [
        { nev: 'Főoldal', url: FRONTEND + '/' },
        { nev: 'Kínálat', url: FRONTEND + '/autok' },
        { nev: 'Termékoldal', url: FRONTEND + '/alkatreszek/' + adatok.alkatreszek.futomu },
    ];
    const nezetek = [
        { nev: 'mobil', config: undefined },
        { nev: 'asztali', config: desktopConfig },
    ];

    fs.mkdirSync(RIPORT_MAPPA, { recursive: true });
    const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new'] });
    const sorok = [];
    try {
        for (const nezet of nezetek) {
            for (const oldal of oldalak) {
                const eredmeny = await lighthouse(oldal.url, { port: chrome.port, output: 'html', logLevel: 'error' }, nezet.config);
                const lhr = eredmeny.lhr;
                const pont = (kategoria) => Math.round(lhr.categories[kategoria].score * 100);
                const ertek = (audit) => lhr.audits[audit].displayValue;
                const fajlnev = oldal.nev.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + nezet.nev + '.html';
                fs.writeFileSync(path.join(RIPORT_MAPPA, fajlnev), eredmeny.report);
                sorok.push('| ' + oldal.nev + ' | ' + nezet.nev + ' | ' + pont('performance') + ' | ' + pont('accessibility') + ' | ' + pont('best-practices')
                    + ' | ' + pont('seo') + ' | ' + ertek('first-contentful-paint') + ' | ' + ertek('largest-contentful-paint') + ' | ' + ertek('total-blocking-time')
                    + ' | ' + ertek('cumulative-layout-shift') + ' |');
                console.log(oldal.nev + ' (' + nezet.nev + '): teljesítmény ' + pont('performance') + ', akadálymentesség ' + pont('accessibility')
                    + ', bevált gyakorlatok ' + pont('best-practices') + ', SEO ' + pont('seo'));

                // a nem 100%-os kategóriák hibás auditjai (hogy tudjuk, mit kell javítani)
                for (const kategoria of ['accessibility', 'best-practices', 'seo']) {
                    for (const hivatkozas of lhr.categories[kategoria].auditRefs) {
                        const audit = lhr.audits[hivatkozas.id];
                        if (hivatkozas.weight > 0 && audit.score !== null && audit.score < 1) {
                            console.log('   - [' + kategoria + '] ' + audit.id + ': ' + audit.title);
                        }
                    }
                }
            }
        }
    } finally {
        chrome.kill();
    }

    console.log('\n| Oldal | Nézet | Teljesítmény | Akadálymentesség | Bevált gyakorlatok | SEO | FCP | LCP | TBT | CLS |');
    console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const sor of sorok) {
        console.log(sor);
    }
    console.log('\nA részletes riportok: ' + RIPORT_MAPPA);
};

meres()
    .then(() => {
        leallitas();
        process.exit(0);
    })
    .catch((hiba) => {
        console.error(hiba);
        leallitas();
        process.exit(1);
    });
