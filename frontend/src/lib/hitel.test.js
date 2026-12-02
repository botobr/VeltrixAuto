import { describe, expect, it } from 'vitest';
import { haviReszlet, legkisebbHaviReszlet } from './hitel';

describe('haviReszlet', () => {
    it('0 Ft hitelnél nincs törlesztőrészlet', () => {
        expect(haviReszlet(0, 60, 9.9)).toBe(0);
        expect(haviReszlet(-5000, 60, 9.9)).toBe(0);
    });

    it('kamat nélkül a hitelösszeg egyenlő részekre oszlik', () => {
        expect(haviReszlet(1200000, 12, 0)).toBe(100000);
    });

    it('9,9% THM-mel 1 millió Ft 12 hónapra (kézzel számolt érték)', () => {
        // havi kamat: 1,099^(1/12) - 1, részlet: P * r / (1 - (1 + r)^-n)
        expect(haviReszlet(1000000, 12, 9.9)).toBeCloseTo(87672.97, 1);
    });

    it('hosszabb futamidőnél kisebb a részlet, de több a visszafizetendő', () => {
        const rovid = haviReszlet(5000000, 24, 9.9);
        const hosszu = haviReszlet(5000000, 96, 9.9);
        expect(hosszu).toBeLessThan(rovid);
        expect(hosszu * 96).toBeGreaterThan(rovid * 24);
    });
});

describe('legkisebbHaviReszlet', () => {
    it('30% önerő, 96 hónap, kerekítve', () => {
        // 7 000 000 Ft-os autó: 4 900 000 Ft hitel
        expect(legkisebbHaviReszlet(7000000)).toBe(73005);
    });
});
