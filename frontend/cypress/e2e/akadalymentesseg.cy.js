// Akadálymentességi ellenőrzés (axe-core, WCAG 2.1 A és AA) az oldal összes fő nézetén.
// Ha egy oldalon hibát talál, a teszt kiírja a szabályt és az érintett elemeket.

// megvárjuk, amíg az oldal betölt (nincs pörgő ikon és üres helyfoglaló kártya)
const betoltve = () => {
    cy.get('main').should('exist');
    cy.get('.porgo').should('not.exist');
    cy.get('.auto-vaz').should('not.exist');
};

const ellenoriz = (utvonal, beallitasok = {}) => {
    cy.visit(utvonal, beallitasok);
    betoltve();
    cy.akadalymentesseg();
};

// Az animációk alatt az elemek egy pillanatig átlátszóak, ezért csökkentett mozgással ellenőrzünk
// (ilyenkor az oldal azonnal a végső állapotában jelenik meg).
before(() => {
    cy.csokkentettMozgas(true);
});

after(() => {
    cy.csokkentettMozgas(false);
});

describe('Akadálymentesség – nyilvános oldalak', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('főoldal, kínálat, autó adatlap', function () {
        ellenoriz('/');
        ellenoriz('/autok');
        ellenoriz('/autok/' + this.adatok.autok.bmw);
    });

    it('webshop: lista és termékoldal', function () {
        ellenoriz('/alkatreszek');
        ellenoriz('/alkatreszek/' + this.adatok.alkatreszek.futomu);
        // értékelésekkel, és elfogyott termék az értesítő űrlappal
        ellenoriz('/alkatreszek/' + this.adatok.alkatreszek.dob);
        ellenoriz('/alkatreszek/' + this.adatok.alkatreszek.chip);
    });

    it('kosár és pénztár', function () {
        ellenoriz('/kosar');
        const kosar = JSON.stringify([{ id: this.adatok.alkatreszek.szuro, mennyiseg: 1 }]);
        const kosarral = {
            onBeforeLoad: (win) => {
                win.localStorage.setItem('veltrix-kosar', kosar);
            },
        };
        ellenoriz('/kosar', kosarral);
        ellenoriz('/penztar', kosarral);

        // beváltott kuponnal
        const kuponnal = {
            onBeforeLoad: (win) => {
                win.localStorage.setItem('veltrix-kosar', kosar);
                win.localStorage.setItem('veltrix-kupon', JSON.stringify('TESZT10'));
            },
        };
        ellenoriz('/kosar', kuponnal);
    });

    it('belépés, regisztráció, elfelejtett jelszó', () => {
        ellenoriz('/belepes');
        ellenoriz('/regisztracio');
        ellenoriz('/jelszo-elfelejtve');
    });

    it('tartalmi oldalak és a 404-es oldal', function () {
        ellenoriz('/rolunk');
        ellenoriz('/szolgaltatasok');
        ellenoriz('/aszf');
        ellenoriz('/osszehasonlitas?autok=' + this.adatok.autok.bmw + ',' + this.adatok.autok.golf);
        ellenoriz('/nincs-ilyen-oldal');
    });

    it('mobil nézet nyitott menüvel', () => {
        cy.viewport(390, 844);
        cy.visit('/');
        betoltve();
        cy.get('.nav-menu-gomb').click();
        cy.akadalymentesseg();
    });
});

describe('Akadálymentesség – fiók és admin', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('rendelés oldala csomagkövetéssel, és az admin rendeléskártya', function () {
        const api = Cypress.expose('apiUrl');
        cy.request('POST', api + '/api/rendelesek', {
            tetelek: [{ id: this.adatok.alkatreszek.szuro, mennyiseg: 1 }],
            vevo: { nev: 'Kovács Bence', email: 'bence@pelda.hu', telefon: '+36 30 555 1234' },
            szallitasiMod: 'futar', fizetesiMod: 'utanvet',
            szallitasiCim: { iranyitoszam: '1117', varos: 'Budapest', cim: 'Fő utca 8.' },
            szamlazasiCim: { nev: 'Kovács Bence', iranyitoszam: '1117', varos: 'Budapest', cim: 'Fő utca 8.' },
            aszf: true,
        }).its('body').then((rendeles) => {
            cy.bejelentkezes('admin');
            cy.request(api + '/api/admin/rendelesek').then((lista) => {
                cy.request('PATCH', api + '/api/admin/rendelesek/' + lista.body.rendelesek[0]._id, {
                    csomagkovetes: { futar: 'GLS', csomagszam: '12345678901', link: 'https://pelda.hu/kovetes' },
                });
            });
            ellenoriz('/admin?lap=rendelesek');
            cy.clearCookies();
            ellenoriz('/rendeles/' + encodeURIComponent(rendeles.rendelesSzam) + '?kulcs=' + rendeles.kulcs);
        });
    });

    it('vásárló: fiók fülei', () => {
        cy.bejelentkezes('vasarlo');
        ellenoriz('/fiok');
        ellenoriz('/fiok?lap=rendelesek');
        ellenoriz('/fiok?lap=keresesek');
        ellenoriz('/fiok?lap=profil');
    });

    it('admin: dashboard és a fülek', () => {
        cy.bejelentkezes('admin');
        ellenoriz('/admin');
        ellenoriz('/admin?lap=hirdetesek');
        ellenoriz('/admin?lap=rendelesek');
        ellenoriz('/admin?lap=alkatreszek');
        ellenoriz('/admin?lap=erdeklodesek');
        ellenoriz('/admin?lap=telephelyek');
        ellenoriz('/admin?lap=felhasznalok');
        ellenoriz('/admin?lap=kuponok');
        ellenoriz('/admin?lap=ertekelesek');
    });

    it('admin: szerkesztő űrlapok', () => {
        cy.bejelentkezes('admin');
        ellenoriz('/admin/autok/uj');
        ellenoriz('/admin/alkatreszek/uj');
    });
});
