// Saját Cypress parancsok a tesztekhez.
// A tesztadatok a backend/tests/e2e/szerver.js fájlban vannak (felhasználók, autók, alkatrészek).

// a tesztszerver címe
const api = (utvonal) => {
    return Cypress.expose('apiUrl') + utvonal;
};

// Az adatbázis visszaállítása a tesztadatokra. Az id-kat @adatok néven lehet elérni.
Cypress.Commands.add('visszaallitas', () => {
    cy.clearCookies();
    cy.clearLocalStorage();
    return cy.request('POST', api('/__e2e/visszaallitas')).its('body').as('adatok');
});

// a tesztfelhasználók e-mail címei
const TESZT_EMAILEK = {
    admin: 'admin@teszt.hu',
    ertekesito: 'ertekesito@teszt.hu',
    vasarlo: 'vasarlo@teszt.hu',
};

// Bejelentkezés a felület nélkül (gyorsabb). Szerepkör: admin, ertekesito vagy vasarlo.
Cypress.Commands.add('bejelentkezes', (szerep) => {
    return cy.request('POST', api('/api/auth/bejelentkezes'), { email: TESZT_EMAILEK[szerep], jelszo: 'Teszt1234' });
});

// Űrlap mező keresése a felirata alapján, pl. cy.mezo('Teljes név')
Cypress.Commands.add('mezo', (cimke) => {
    return cy.contains('label', cimke).then(($label) => {
        const id = $label.attr('for');
        if (id) {
            return cy.get('#' + CSS.escape(id));
        }
        // ha nincs for, akkor a label-en belül van a mező
        return cy.wrap($label).find('input, select, textarea').first();
    });
});

// a legutóbbi rendelés a tesztszerverről
Cypress.Commands.add('utolsoRendeles', () => {
    return cy.request(api('/__e2e/rendelesek/utolso')).its('body');
});

// a Stripe visszajelzés (sikeres fizetés vagy lejárat) szimulálása
Cypress.Commands.add('stripeVisszajelzes', (munkamenetId, tipus = 'sikeres') => {
    return cy.request('POST', api('/__e2e/fizetes/' + munkamenetId), { tipus: tipus });
});

// az e-mailek, amiket a tesztszerver "elküldött"
Cypress.Commands.add('levelek', () => {
    return cy.request(api('/__e2e/levelek')).its('body');
});

// Szöveg ellenőrzése úgy, hogy a szóközök fajtája ne számítson.
// A magyar számformázás (pl. "2 490 000 Ft") speciális szóközt használ, ezért kell.
// Példa: cy.get('.reszletek-ar').szoveg('2 490 000 Ft')
Cypress.Commands.add('szoveg', { prevSubject: 'element' }, (elem, ...vartak) => {
    return cy.wrap(elem, { log: false }).should(($el) => {
        const szoveg = $el.text().replace(/\s+/g, ' ');
        for (const vart of vartak) {
            expect(szoveg).to.include(vart);
        }
    });
});

// ---------- Akadálymentesség (axe-core) ----------

// Az oldal akadálymentességi ellenőrzése az axe-core-ral (WCAG 2.1 "A" és "AA" szabályok).
// Ha hibát talál, a teszt elbukik, és kiírja, melyik szabály, melyik elemeknél.
// Példa: cy.akadalymentesseg()
// Ha { csakJelentes: true }, nem bukik el, hanem visszaadja a hibák listáját (felméréshez).
Cypress.Commands.add('akadalymentesseg', (beallitasok = {}) => {
    // az eredeti axe-core fájlt olvassuk be (a webpack által átalakított változat a böngészőben nem futna)
    cy.readFile('node_modules/axe-core/axe.min.js', { log: false }).then((axeForras) => {
        return cy.window({ log: false }).then((win) => {
            // az animációk kikapcsolása, hogy a beúszó (még átlátszó) elemek ne zavarják a kontraszt mérését
            if (!win.document.getElementById('teszt-animacio-nelkul')) {
                const stilus = win.document.createElement('style');
                stilus.id = 'teszt-animacio-nelkul';
                stilus.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }';
                win.document.head.appendChild(stilus);
            }
            // az axe-core betöltése az oldalba (egyszer)
            if (!win.axe) {
                win.eval(axeForras);
            }
            return win.axe.run(win.document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            });
        });
    }).then((eredmeny) => {
        const hibak = eredmeny.violations;
        const sorok = [];
        for (const hiba of hibak) {
            const elemek = hiba.nodes.slice(0, 4).map((elem) => elem.target.join(' ')).join(' | ');
            sorok.push(hiba.id + ' [' + hiba.impact + ', ' + hiba.nodes.length + ' db]: ' + hiba.help + ' → ' + elemek);
            Cypress.log({ name: 'akadálymentesség', message: hiba.id + ': ' + hiba.help + ' (' + hiba.nodes.length + ' elem)' });
        }
        if (beallitasok.csakJelentes) {
            return sorok;
        }
        const uzenet = 'akadálymentességi hibák: ' + sorok.join(' ||| ');
        expect(hibak.length, uzenet).to.equal(0);
        return sorok;
    });
});

// Csökkentett mozgás bekapcsolása a böngészőben (mint amikor a felhasználó a gépén kikapcsolja az animációkat).
// Az akadálymentességi ellenőrzésnél kell: egy éppen beúszó (félig átlátszó) elem kontrasztját az axe hibásnak látná.
Cypress.Commands.add('csokkentettMozgas', (be = true) => {
    return Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setEmulatedMedia',
        params: { media: 'screen', features: [{ name: 'prefers-reduced-motion', value: be ? 'reduce' : 'no-preference' }] },
    });
});

