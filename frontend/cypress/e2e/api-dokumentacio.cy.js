// API dokumentáció (Swagger UI): betölt, és a végpontok ki is próbálhatók (bejelentkezés után a védettek is).

// egy végpont kipróbálása a Swagger felületen
const kiprobalas = (metodus, utvonal, torzs) => {
    cy.get('.opblock-' + metodus)
        .filter((index, elem) => Cypress.$(elem).find('.opblock-summary-path').attr('data-path') === utvonal)
        .first()
        .as('vegpont');
    cy.get('@vegpont').find('.opblock-summary').click();
    cy.get('@vegpont').contains('button', 'Try it out').click();
    if (torzs) {
        cy.get('@vegpont').find('textarea.body-param__text').clear().type(JSON.stringify(torzs), { parseSpecialCharSequences: false, delay: 0 });
    }
    cy.get('@vegpont').contains('button', 'Execute').click();
};

describe('API dokumentáció', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('a Swagger oldal betölt, és a bejelentkezés után a védett végpont is kipróbálható', () => {
        cy.visit(`${Cypress.expose('apiUrl')}/api-docs/`);
        cy.contains('.title', 'Veltrix Autók API').should('be.visible');
        cy.contains('.opblock-tag', 'Webshop – termékek').should('be.visible');

        // bejelentkezés nélkül a profil 401
        kiprobalas('get', '/api/auth/profil');
        cy.get('@vegpont').find('.live-responses-table .response-col_status').should('contain', '401');

        // bejelentkezés a Swagger oldalon
        kiprobalas('post', '/api/auth/bejelentkezes', { email: 'vasarlo@teszt.hu', jelszo: 'Teszt1234' });
        cy.get('@vegpont').find('.live-responses-table .response-col_status').should('contain', '200');

        // most már a profil is működik (a böngésző elküldi a munkamenet sütit)
        cy.reload();
        kiprobalas('get', '/api/auth/profil');
        cy.get('@vegpont').find('.live-responses-table .response-col_status').should('contain', '200');
        cy.get('@vegpont').find('.live-responses-table').should('contain', 'vasarlo@teszt.hu');
    });
});
