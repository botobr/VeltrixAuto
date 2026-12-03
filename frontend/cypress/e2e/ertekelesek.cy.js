// "Értesíts, ha újra kapható" és a termékértékelések.

describe('Értesítés, ha újra kapható', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('feliratkozás az elfogyott termékre, és e-mail a készlet feltöltésekor', function () {
        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.chip}`);

        cy.get('.keszlet-ertesito').within(() => {
            cy.contains('Értesíts, ha újra kapható').should('be.visible');
            cy.mezo('E-mail cím').type('anna@pelda.hu');
            cy.contains('button', 'Kérem').click();
        });
        cy.contains('[role=status]', 'anna@pelda.hu').should('be.visible');

        // az admin feltölti a készletet
        cy.bejelentkezes('admin');
        cy.visit('/admin?lap=alkatreszek');
        cy.contains('tr', 'GTS Black chiptuning box').find('.keszlet-mezo').clear().type('3{enter}');
        cy.contains('tr', 'GTS Black chiptuning box').find('.keszlet-mezo').should('have.value', '3');

        // a levél a háttérben megy ki
        cy.wait(500);
        cy.levelek().then((levelek) => {
            const level = levelek.find((l) => l.targy.startsWith('Újra kapható: GTS Black chiptuning box'));
            expect(level, 'értesítő levél').to.not.equal(undefined);
            expect(level.cimzett).to.deep.equal(['anna@pelda.hu']);
        });

        // most már kapható, nincs feliratkozó űrlap
        cy.clearCookies();
        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.chip}`);
        cy.contains('button', 'Kosárba').should('not.be.disabled');
        cy.get('.keszlet-ertesito').should('not.exist');
    });
});

describe('Termékértékelések', () => {
    beforeEach(() => {
        cy.visszaallitas();
    });

    it('a jóváhagyott értékelés látszik a kártyán és a termékoldalon', function () {
        cy.visit('/alkatreszek');
        cy.contains('.alkatresz-kartya', 'Sport hátsó dob').find('.alkatresz-kartya-ertekeles').should('contain', '4 (1)');

        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.dob}`);
        cy.get('.alkatresz-ertekeles-link').should('contain', '1 értékelés');
        cy.get('#ertekelesek').within(() => {
            cy.get('.ertekeles').should('have.length', 1).and('contain', 'Vásárló V.').and('contain', 'Szép hangja van');
            // a jóváhagyásra váró nem látszik
            cy.contains('Kiváló minőség').should('not.exist');
            cy.contains('a', 'Jelentkezz be').should('be.visible');
        });
    });

    it('csak vásárló írhat; az admin jóváhagyása után mindenki látja', function () {
        // még nem vette meg
        cy.bejelentkezes('vasarlo');
        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.futomu}`);
        cy.get('#ertekelesek').should('contain', 'Értékelést az írhat, aki megvásárolta');

        // megrendelte és átvette
        cy.request('POST', `${Cypress.expose('apiUrl')}/__e2e/teljesitett-rendeles`, { email: 'vasarlo@teszt.hu', alkatresz: this.adatok.alkatreszek.futomu });
        cy.reload();
        cy.get('#ertekelesek').within(() => {
            cy.contains('h3', 'Értékeld a terméket').should('be.visible');
            // csillag nélkül nem küldhető
            cy.mezo('Véleményed').type('Pontosan illett, a beállítás is könnyű volt.');
            cy.contains('button', 'Értékelés küldése').click();
            cy.contains('[role=alert]', 'Válassz 1 és 5 csillag között').should('be.visible');

            cy.contains('.csillag-valaszto label', '4 csillag').click();
            cy.contains('button', 'Értékelés küldése').click();
            cy.contains('[role=status]', 'jóváhagyás után jelenik meg').should('be.visible');
            cy.get('.ertekeles-sajat').should('contain', 'Jóváhagyásra vár').and('contain', 'Pontosan illett');
        });

        cy.levelek().then((levelek) => {
            expect(levelek.some((l) => l.targy.startsWith('Új értékelés vár jóváhagyásra'))).to.equal(true);
        });

        // az admin jóváhagyja
        cy.bejelentkezes('admin');
        cy.visit('/admin?lap=ertekelesek');
        cy.contains('.admin-ertekeles', 'Pontosan illett').within(() => {
            cy.contains('Vásárló V.').should('be.visible');
            cy.contains('button', 'Jóváhagyás').click();
        });
        cy.contains('.admin-ertekeles', 'Pontosan illett').should('not.exist');
        cy.contains('button', 'Jóváhagyva').should('contain', '(2)');

        // vendégként is látszik
        cy.clearCookies();
        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.futomu}`);
        cy.get('.alkatresz-ertekeles-link').should('contain', '1 értékelés');
        cy.get('#ertekelesek .ertekeles').should('have.length', 1).and('contain', 'Pontosan illett');
    });

    it('admin: elutasított értékelés nem jelenik meg', function () {
        cy.bejelentkezes('admin');
        cy.visit('/admin?lap=ertekelesek');
        cy.contains('button', 'Jóváhagyásra vár').should('contain', '(1)');
        cy.contains('.admin-ertekeles', 'Kiváló minőség').contains('button', 'Elutasítás').click();
        cy.contains('h3', 'Nincs értékelés ebben a nézetben').should('be.visible');

        cy.contains('button', 'Elutasítva').click();
        cy.contains('.admin-ertekeles', 'Kiváló minőség').should('be.visible');

        cy.clearCookies();
        cy.visit(`/alkatreszek/${this.adatok.alkatreszek.dob}`);
        cy.get('#ertekelesek .ertekeles').should('have.length', 1);
        cy.contains('Kiváló minőség').should('not.exist');
    });
});
