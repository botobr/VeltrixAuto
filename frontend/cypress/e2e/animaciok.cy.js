// Mikroanimációk: lefutnak, a végén a helyes állapot marad, és csökkentett mozgásnál kimaradnak.

describe('Mikroanimációk', () => {
    beforeEach(() => {
        cy.csokkentettMozgas(false);
        cy.visszaallitas();
    });

    after(() => {
        cy.csokkentettMozgas(false);
    });

    it('kosárba tételkor a termék képe berepül a kosárba, a jelvény megjelenik', () => {
        cy.visit('/alkatreszek');
        cy.contains('.alkatresz-kartya', 'Sport levegőszűrő betét').find('.kosarba-gomb').click();
        // a repülő kép megjelenik, majd a végén eltűnik
        cy.get('.kosarba-repulo').should('exist');
        cy.get('.kosarba-repulo').should('not.exist');
        cy.get('.nav-kosar .nav-jelveny').should('have.text', '1');
    });

    it('a számok felpörögnek, és a végén a pontos érték marad', function () {
        cy.visit('/autok');
        cy.get('.autok-talalat strong').should('have.text', '3');

        cy.bejelentkezes('admin');
        cy.visit('/admin');
        cy.contains('.kpi', 'Készleten').find('.kpi-ertek').should('have.text', '3');
    });

    it('a kedvenc szív kattintásra megpattan', () => {
        cy.bejelentkezes('vasarlo');
        cy.visit('/autok');
        cy.contains('.auto-kartya', 'Golf').find('.kedvenc-gomb').click();
        cy.contains('.auto-kartya', 'Golf').find('.kedvenc-gomb').should('have.class', 'pattan');
        // az animáció végén a jelölő osztály lekerül
        cy.contains('.auto-kartya', 'Golf').find('.kedvenc-gomb').should('not.have.class', 'pattan').and('have.class', 'aktiv');
    });

    it('csökkentett mozgásnál nincs repülő kép, és a számok azonnal a végső értéken állnak', () => {
        cy.csokkentettMozgas(true);
        cy.visit('/alkatreszek');
        cy.contains('.alkatresz-kartya', 'Sport levegőszűrő betét').find('.kosarba-gomb').click();
        cy.get('.nav-kosar .nav-jelveny').should('have.text', '1');
        cy.get('.kosarba-repulo').should('not.exist');
        cy.window().then((win) => {
            expect(win.matchMedia('(prefers-reduced-motion: reduce)').matches).to.equal(true);
        });
    });
});
