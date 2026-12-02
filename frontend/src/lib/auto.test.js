import { describe, expect, it } from 'vitest';
import {
    AUTO_MEZOK, autoNev, autoUrl, egyediMezokAdatokbol, formatAr, formatHonap, igenNem, kepMeret, kuldhetoAdatok,
    muszakiAdatok, szamMezokElonezethez, uresUrlap, urlapAdatokbol,
} from './auto';

const szokozok = (szoveg) => szoveg.replace(/\s/g, ' ');

describe('urlapAdatokbol', () => {
    it('az üres űrlapon minden mező szöveg, az alapértékek beállnak', () => {
        const urlap = uresUrlap();
        for (const mezo of AUTO_MEZOK) {
            expect(typeof urlap[mezo[0]], mezo[0]).toBe('string');
        }
        expect(urlap.statusz).toBe('elerheto');
        expect(urlap.lathato).toBe(true);
        expect(urlap.kiemelt).toBe(false);
        expect(urlap.kepek).toEqual([]);
    });

    it('a szerver adataiból: szám szöveggé, dátum ÉÉÉÉ-HH-NN, igen/nem, telephely id', () => {
        const urlap = urlapAdatokbol({
            marka: 'BMW',
            evjarat: 2019,
            fogyasztas: null,
            muszaki_vizsga: '2027-05-01T00:00:00.000Z',
            szervizkonyv: false,
            serulesmentes: true,
            telephely: { _id: 't1', nev: 'Budaörs' },
            eladasi_ar: 0,
            lathato: false,
            kepek: [{ url: 'a.jpg', publicId: 'p1' }, { url: 'b.jpg' }],
        });
        expect(urlap.evjarat).toBe('2019');
        expect(urlap.fogyasztas).toBe('');
        expect(urlap.muszaki_vizsga).toBe('2027-05-01');
        expect(urlap.szervizkonyv).toBe('false');
        expect(urlap.serulesmentes).toBe('true');
        expect(urlap.tulajdonosok_szama).toBe('');
        expect(urlap.telephely).toBe('t1');
        expect(urlap.eladasi_ar).toBe('0');
        expect(urlap.lathato).toBe(false);
        expect(urlap.kepek).toHaveLength(1);
    });

    it('a telephely csak id is lehet', () => {
        expect(urlapAdatokbol({ telephely: 't2' }).telephely).toBe('t2');
    });
});

describe('egyediMezokAdatokbol', () => {
    it('csak a listában nem szereplő értékek számítanak egyedinek', () => {
        const egyedi = egyediMezokAdatokbol({ szin: 'Fekete', kivitel: 'Limuzin', uzemanyag: '', szarmazasi_hely: 'Japán' });
        expect(egyedi).toEqual({ szin: false, kivitel: true, uzemanyag: false, szarmazasi_hely: false });
    });
});

describe('szamMezokElonezethez', () => {
    it('szövegből szám, tizedesvesszővel is; üresből null; igen/nem logikai', () => {
        const eredmeny = szamMezokElonezethez({ vetel_ar: '8990000', fogyasztas: '5,8', co2: '', szervizkonyv: 'true', serulesmentes: 'false' });
        expect(eredmeny.vetel_ar).toBe(8990000);
        expect(eredmeny.fogyasztas).toBe(5.8);
        expect(eredmeny.co2).toBe(null);
        expect(eredmeny.szervizkonyv).toBe(true);
        expect(eredmeny.serulesmentes).toBe(false);
        expect(eredmeny.marka).toBeUndefined();
    });
});

describe('kuldhetoAdatok', () => {
    it('az összes mező és a hirdetés beállításai mennek, a képekből csak a szükséges adatok', () => {
        const urlap = { ...uresUrlap(), marka: 'Audi', kepek: [{ url: 'u', publicId: 'p', tipus: 'kulso', leiras: '', felesleges: 1 }] };
        const adatok = kuldhetoAdatok(urlap);
        expect(adatok.marka).toBe('Audi');
        expect(adatok.statusz).toBe('elerheto');
        expect('eladasi_ar' in adatok).toBe(true);
        expect(adatok.kepek).toEqual([{ url: 'u', publicId: 'p', tipus: 'kulso', leiras: '' }]);
    });
});

describe('formázás', () => {
    it('formatAr: ár nélkül "Érdeklődj"', () => {
        expect(szokozok(formatAr(2490000))).toBe('2 490 000 Ft');
        expect(formatAr(0)).toBe('Érdeklődj');
        expect(formatAr(null)).toBe('Érdeklődj');
    });

    it('formatHonap: hiányzó dátumnál null', () => {
        expect(formatHonap(null)).toBe(null);
        expect(formatHonap('2026-03-15')).toMatch(/2026\. március/);
    });

    it('autoNev és autoUrl', () => {
        expect(autoNev({ marka: 'BMW', modell: 'E46 318CI' })).toBe('BMW E46 318CI');
        expect(autoNev({ marka: 'BMW' })).toBe('BMW');
        expect(autoUrl({ slug: 'bmw-e46-2001-abc', _id: 'abc' })).toBe('/autok/bmw-e46-2001-abc');
        expect(autoUrl({ _id: 'abc' })).toBe('/autok/abc');
    });

    it('igenNem: csak igaz/hamis értékre ad szöveget', () => {
        expect(igenNem(true)).toBe('Igen');
        expect(igenNem(false)).toBe('Nem');
        expect(igenNem(null)).toBe(null);
    });
});

describe('muszakiAdatok', () => {
    const auto = {
        evjarat: 2019, kmora_allas: 85000, kivitel: 'Sedan', uzemanyag: 'Dízel', teljesitmeny: 190, hengerur_tartalom: 1995,
        fogyasztas: 4.8, ajtok_szama: 4, ulesek_szama: null, szin: 'Fekete', szervizkonyv: true, garancia_honap: 0,
        alvazszam: '', azonosito: 'VX-1',
    };
    const sorok = Object.fromEntries(muszakiAdatok(auto));

    it('LE mellett kW is, fogyasztás literben', () => {
        expect(szokozok(sorok['Teljesítmény'])).toBe('190 LE (140 kW)');
        expect(sorok['Vegyes fogyasztás']).toBe('4,8 l/100 km');
        expect(sorok['Ajtók / ülések']).toBe('4 ajtó · – ülés');
        expect(sorok['Szervizkönyv']).toBe('Vezetett');
        expect(sorok['Garancia']).toBe('Nincs');
    });

    it('az üres adatok sorai kimaradnak', () => {
        expect(sorok['Sebességváltó']).toBeUndefined();
        expect(sorok['Alvázszám']).toBeUndefined();
        expect(sorok['Sérülésmentes']).toBeUndefined();
        for (const ertek of Object.values(sorok)) {
            expect(ertek === null || ertek === undefined || ertek === '').toBe(false);
        }
    });

    it('elektromos autónál kWh/100 km', () => {
        const villany = Object.fromEntries(muszakiAdatok({ uzemanyag: 'Elektromos', fogyasztas: 16.5 }));
        expect(villany['Vegyes fogyasztás']).toBe('16,5 kWh/100 km');
    });
});

describe('kepMeret', () => {
    it('Cloudinary képnél méretezett változat, más képnél az eredeti', () => {
        expect(kepMeret('https://res.cloudinary.com/x/image/upload/v1/a.jpg', 400))
            .toBe('https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_400/v1/a.jpg');
        expect(kepMeret('https://pelda.hu/a.jpg', 400)).toBe('https://pelda.hu/a.jpg');
        expect(kepMeret(null, 400)).toBe(null);
    });
});
