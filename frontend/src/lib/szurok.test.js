import { describe, expect, it } from 'vitest';
import { CIMKE_PARAMETEREK, SZURO_KULCSOK, aktivSzurokSzama, lista, szuroCimkek, szurokParamsbol } from './szurok';

// a magyar számformázás nem törő szóközt használ, ezt sima szóközre cseréljük
const szokozok = (szoveg) => szoveg.replace(/\s/g, ' ');

describe('szurokParamsbol', () => {
    it('csak az ismert és nem üres paramétereket veszi át', () => {
        const params = new URLSearchParams('marka=BMW&minAr=&ismeretlen=1&rendezes=arNovekvo&ujak=1');
        expect(szurokParamsbol(params)).toEqual({ marka: 'BMW', ujak: '1' });
    });

    it('a rendezés nem szűrő', () => {
        expect(SZURO_KULCSOK).not.toContain('rendezes');
    });
});

describe('aktivSzurokSzama', () => {
    it('a keresőszót nem számolja', () => {
        expect(aktivSzurokSzama({ q: 'golf', marka: 'VW', minAr: '1000' })).toBe(2);
        expect(aktivSzurokSzama({})).toBe(0);
    });
});

describe('lista', () => {
    it('vesszővel elválasztott értékek, üres elemek nélkül', () => {
        expect(lista('Benzin,Dízel')).toEqual(['Benzin', 'Dízel']);
        expect(lista('Benzin,,')).toEqual(['Benzin']);
        expect(lista('')).toEqual([]);
        expect(lista(undefined)).toEqual([]);
    });
});

describe('szuroCimkek (a mutációs teszt után)', () => {
    it('modell nélkül csak a márka', () => {
        expect(szuroCimkek({ marka: 'BMW' })).toEqual([['marka', 'BMW']]);
    });

    it('csak minimum vagy csak maximum ár is címke', () => {
        expect(szuroCimkek({ minAr: '1000000' }).map((c) => c[0])).toEqual(['ar']);
        expect(szuroCimkek({ maxAr: '3000000' }).map((c) => c[0])).toEqual(['ar']);
    });

    it('megye és telephely', () => {
        expect(szuroCimkek({ megye: 'Pest,Győr-Moson-Sopron' })).toEqual([['megye', 'Pest, Győr-Moson-Sopron']]);
        expect(szuroCimkek({ telephely: 'abc123' })).toEqual([['telephely', 'Kiválasztott telephely']]);
    });
});

describe('szuroCimkek', () => {
    it('üres szűrőnél nincs címke', () => {
        expect(szuroCimkek({})).toEqual([]);
    });

    it('márka modellel, keresőszó idézőjelben', () => {
        expect(szuroCimkek({ q: 'kombi', marka: 'Skoda', modell: 'Octavia' })).toEqual([
            ['q', '„kombi”'],
            ['marka', 'Skoda Octavia'],
        ]);
    });

    it('tartományok: tól-ig, csak tól, csak ig', () => {
        const cimkek = Object.fromEntries(szuroCimkek({ minAr: '1000000', maxAr: '5000000', kmTol: '50000', teljesitmenyIg: '200' }));
        expect(szokozok(cimkek.ar)).toBe('1 000 000–5 000 000 Ft');
        expect(szokozok(cimkek.km)).toBe('50 000 km-tól');
        expect(cimkek.teljesitmeny).toBe('200 LE-ig');
    });

    it('évjárat: a hiányzó határ helyén három pont', () => {
        expect(szuroCimkek({ evjaratTol: '2015' })).toEqual([['evjarat', '2015–…']]);
    });

    it('több értékű szűrők és kapcsolók', () => {
        expect(szuroCimkek({ uzemanyag: 'Benzin,Hibrid', ujak: '1', garancias: '1' })).toEqual([
            ['uzemanyag', 'Benzin, Hibrid'],
            ['ujak', 'Új hirdetések'],
            ['garancias', 'Garanciális'],
        ]);
    });

    it('minden címkéhez meg van adva, mely paramétereket kell törölni', () => {
        const mindenSzuro = {
            q: 'x', marka: 'A', uzemanyag: 'B', valto: 'C', hajtas: 'D', kivitel: 'E', minAr: '1', evjaratTol: '2000',
            kmIg: '5', teljesitmenyTol: '9', megye: 'Pest', telephely: 'abc', ujak: '1', garancias: '1',
        };
        for (const [kulcs] of szuroCimkek(mindenSzuro)) {
            expect(CIMKE_PARAMETEREK[kulcs], kulcs).toBeDefined();
        }
    });
});
