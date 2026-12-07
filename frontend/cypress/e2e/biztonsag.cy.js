// Biztonsági teszt a böngészőben: a felhasználók által beküldött szöveg (vélemény, érdeklődés)
// nem futhat le kódként (XSS), hanem szövegként jelenik meg.

const TAMADAS = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

// az oldal betöltése úgy, hogy egy esetleges alert() is lebukjon
const megnyitas = (utvonal) => {
    cy.visit(utvonal, {
        onBeforeLoad: (win) => {
            cy.stub(win, 'alert').as('alert');
        },
    });
};

const nemFutottLe = () => {
    cy.window().its('__xss').should('be.undefined');
    cy.get('@alert').should('not.have.been.called');
};

describe('Biztonság: XSS', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('a véleményben és az érdeklődésben küldött HTML/JavaScript szövegként jelenik meg', function () {
        const api = Cypress.expose('apiUrl');
        const termek = this.adatok.alkatreszek.futomu;

        // a vásárló megvette és értékeli a terméket, a szövegben kártékony kód van
        cy.request('POST', api + '/__e2e/teljesitett-rendeles', { email: 'vasarlo@teszt.hu', alkatresz: termek });
        cy.bejelentkezes('vasarlo');
        cy.request('POST', api + '/api/alkatreszek/' + termek + '/ertekelesek', { csillag: 5, szoveg: TAMADAS });

        // érdeklődés ugyanilyen szöveggel (a spamszűrő miatt a kitöltés „régen” kezdődött)
        cy.request('POST', api + '/api/erdeklodesek', {
            auto: this.adatok.autok.golf, nev: 'Teszt Támadó', email: 'tamado@pelda.hu', uzenet: TAMADAS, adatkezeles: true, kezdes: Date.now() - 10000,
        });

        // az admin felületén: jóváhagyásra váró értékelés és az érdeklődés
        cy.bejelentkezes('admin');
        megnyitas('/admin?lap=ertekelesek');
        cy.contains('.admin-ertekeles', '<img src=x').should('be.visible');
        cy.get('.admin-ertekeles img[src="x"]').should('not.exist');
        nemFutottLe();
        cy.contains('.admin-ertekeles', '<img src=x').contains('button', 'Jóváhagyás').click();
        cy.contains('.admin-ertekeles', '<img src=x').should('not.exist');

        megnyitas('/admin?lap=erdeklodesek');
        cy.contains('.erdeklodes', '<script>window.__xss=2</script>').should('be.visible');
        cy.get('.erdeklodes img[src="x"]').should('not.exist');
        nemFutottLe();

        // a nyilvános termékoldalon
        cy.clearCookies();
        megnyitas('/alkatreszek/' + termek);
        cy.get('#ertekelesek .ertekeles').should('contain', '<img src=x onerror=');
        cy.get('#ertekelesek img[src="x"]').should('not.exist');
        cy.get('#ertekelesek script').should('not.exist');
        nemFutottLe();
    });
});
