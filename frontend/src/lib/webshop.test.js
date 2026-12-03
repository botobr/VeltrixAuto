import { describe, expect, it } from 'vitest';
import { alkatreszUrl, alkatreszUrlapbol, atlagSzoveg, ft, keszletSzoveg, kompatibilitasSzoveg, uresAlkatresz } from './webshop';

const szokozok = (szoveg) => szoveg.replace(/\s/g, ' ');

describe('ft', () => {
    it('ezres tagolás, forintra kerekítve', () => {
        expect(szokozok(ft(1234567))).toBe('1 234 567 Ft');
        expect(szokozok(ft(990.6))).toBe('991 Ft');
    });

    it('hiányzó értéknél 0 Ft', () => {
        expect(ft(null)).toBe('0 Ft');
        expect(ft(undefined)).toBe('0 Ft');
    });
});

describe('keszletSzoveg', () => {
    it('elfogyott, utolsó darabok, készleten', () => {
        expect(keszletSzoveg(0)).toEqual({ szoveg: 'Elfogyott', tipus: 'elfogyott' });
        expect(keszletSzoveg(-1).tipus).toBe('elfogyott');
        expect(keszletSzoveg(2)).toEqual({ szoveg: 'Utolsó 2 db', tipus: 'utolso' });
        expect(keszletSzoveg(3)).toEqual({ szoveg: 'Készleten', tipus: 'keszleten' });
    });
});

describe('kompatibilitasSzoveg', () => {
    it('márka, modell és évjárat', () => {
        expect(kompatibilitasSzoveg({ marka: 'BMW', modell: 'E46', evjaratTol: 1998, evjaratIg: 2006 })).toBe('BMW E46 (1998–2006)');
    });

    it('modell nélkül a márka minden modellje, hiányzó évjárat helyén három pont', () => {
        expect(kompatibilitasSzoveg({ marka: 'Audi', modell: '', evjaratTol: 2015, evjaratIg: null })).toBe('Audi – minden modell (2015–…)');
        expect(kompatibilitasSzoveg({ marka: 'Opel', modell: 'Astra H' })).toBe('Opel Astra H');
    });
});

describe('atlagSzoveg', () => {
    it('tizedesvesszővel írja ki az átlagot', () => {
        expect(atlagSzoveg(4.5)).toBe('4,5');
        expect(atlagSzoveg(5)).toBe('5');
    });
});

describe('alkatreszUrl', () => {
    it('a slugot használja, ha nincs, az azonosítót', () => {
        expect(alkatreszUrl({ slug: 'kw-v3-123', _id: '123' })).toBe('/alkatreszek/kw-v3-123');
        expect(alkatreszUrl({ _id: '123' })).toBe('/alkatreszek/123');
        expect(alkatreszUrl({ id: '456' })).toBe('/alkatreszek/456');
    });
});

describe('uresAlkatresz', () => {
    it('az új termék nem univerzális, nem kiemelt, de látható', () => {
        const urlap = uresAlkatresz();
        expect(urlap.univerzalis).toBe(false);
        expect(urlap.kiemelt).toBe(false);
        expect(urlap.lathato).toBe(true);
        expect(urlap.keszlet).toBe('0');
    });
});

describe('alkatreszUrlapbol', () => {
    it('a hiányzó (undefined) évjáratból is üres mező lesz', () => {
        const urlap = alkatreszUrlapbol({ kompatibilitas: [{ marka: 'BMW', modell: '' }], kepek: [], parameterek: [] });
        expect(urlap.kompatibilitas[0].evjaratTol).toBe('');
        expect(urlap.kompatibilitas[0].evjaratIg).toBe('');
    });
});

describe('alkatreszUrlapbol (szerver adataiból)', () => {
    it('a null értékekből üres mező lesz, a fel nem töltött képek kimaradnak', () => {
        const urlap = alkatreszUrlapbol({
            nev: 'Futómű',
            ar: 400000,
            akciosAr: null,
            keszlet: 0,
            kepek: [{ url: 'a.jpg', publicId: 'veltrix/autok/a' }, { url: 'b.jpg' }],
            kompatibilitas: [{ marka: 'BMW', modell: '', evjaratTol: null, evjaratIg: 2019 }],
        });
        expect(urlap.akciosAr).toBe('');
        expect(urlap.keszlet).toBe(0);
        expect(urlap.kepek).toHaveLength(1);
        expect(urlap.kompatibilitas[0]).toEqual({ marka: 'BMW', modell: '', evjaratTol: '', evjaratIg: 2019 });
        // az üres űrlap mezői is megvannak
        expect(urlap.lathato).toBe(true);
        expect(urlap.parameterek).toEqual([]);
    });

    it('az üres űrlap minden alkalommal új objektum', () => {
        const elso = uresAlkatresz();
        elso.kepek.push('x');
        expect(uresAlkatresz().kepek).toEqual([]);
    });
});
