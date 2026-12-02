import { afterEach, describe, expect, it, vi } from 'vitest';
import { ir, olvas } from './tarolo';

afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

describe('tarolo', () => {
    it('elmenti és visszaolvassa az értéket (JSON-ként)', () => {
        ir('proba', { a: 1, lista: [1, 2] });
        expect(olvas('proba', null)).toEqual({ a: 1, lista: [1, 2] });
        expect(localStorage.getItem('proba')).toBe('{"a":1,"lista":[1,2]}');
    });

    it('ha nincs ilyen kulcs, az alapértéket adja', () => {
        expect(olvas('nincs', 'alap')).toBe('alap');
    });

    it('sessionStorage-ba is tud írni', () => {
        ir('munkamenet', [1], 'session');
        expect(olvas('munkamenet', null, 'session')).toEqual([1]);
        expect(olvas('munkamenet', null)).toBe(null);
    });

    it('hibás JSON-nál az alapértéket adja', () => {
        localStorage.setItem('rossz', '{nem json');
        expect(olvas('rossz', [])).toEqual([]);
    });

    it('ha a tároló nem elérhető (pl. privát mód), nem dob hibát', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('QuotaExceededError');
        });
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('SecurityError');
        });
        expect(() => ir('x', 1)).not.toThrow();
        expect(olvas('x', 'alap')).toBe('alap');
    });
});
