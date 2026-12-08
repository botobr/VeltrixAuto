import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { kosarbaRepules, mozgasCsokkentve, oldalKulcs, useSzamlalo } from './animacio';

// a böngésző "mozgás" beállítása (a jsdom-ban alapból nincs matchMedia)
const mozgasBeallitasa = (csokkentett) => {
    vi.stubGlobal('matchMedia', (lekerdezes) => ({ matches: csokkentett && lekerdezes.includes('reduce'), media: lekerdezes }));
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('mozgasCsokkentve', () => {
    it('ha a böngésző nem tudja megmondani, nem animálunk', () => {
        vi.stubGlobal('matchMedia', undefined);
        expect(mozgasCsokkentve()).toBe(true);
    });

    it('a felhasználó beállítását követi', () => {
        mozgasBeallitasa(true);
        expect(mozgasCsokkentve()).toBe(true);
        mozgasBeallitasa(false);
        expect(mozgasCsokkentve()).toBe(false);
    });
});

describe('useSzamlalo', () => {
    it('csökkentett mozgásnál azonnal a célértéket adja', () => {
        mozgasBeallitasa(true);
        const { result } = renderHook(() => useSzamlalo(1234));
        expect(result.current).toBe(1234);
    });

    it('0-ról indul, és a végén pontosan a célértéken áll meg', () => {
        mozgasBeallitasa(false);
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
        const { result } = renderHook(() => useSzamlalo(1000, { idotartam: 500 }));
        expect(result.current).toBe(0);

        act(() => {
            vi.advanceTimersByTime(250);
        });
        expect(result.current).toBeGreaterThan(0);
        expect(result.current).toBeLessThan(1000);

        act(() => {
            vi.advanceTimersByTime(400);
        });
        expect(result.current).toBe(1000);
    });

    it('nullarol: false esetén az első megjelenéskor nem animál, csak a változásnál', () => {
        mozgasBeallitasa(false);
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
        const { result, rerender } = renderHook(({ cel }) => useSzamlalo(cel, { nullarol: false, idotartam: 400 }), { initialProps: { cel: 500 } });
        expect(result.current).toBe(500);

        rerender({ cel: 700 });
        act(() => {
            vi.advanceTimersByTime(200);
        });
        expect(result.current).toBeGreaterThan(500);
        expect(result.current).toBeLessThan(700);
        act(() => {
            vi.advanceTimersByTime(300);
        });
        expect(result.current).toBe(700);
    });

    it('ha nem szám (pl. még nincs adat), változatlanul visszaadja', () => {
        mozgasBeallitasa(false);
        const { result } = renderHook(() => useSzamlalo(null));
        expect(result.current).toBe(null);
    });
});

describe('kosarbaRepules', () => {
    it('csökkentett mozgásnál, kép nélkül vagy kosár ikon nélkül nem csinál semmit', () => {
        mozgasBeallitasa(true);
        const kep = document.createElement('img');
        document.body.appendChild(kep);
        expect(kosarbaRepules(kep)).toBe(false);

        mozgasBeallitasa(false);
        expect(kosarbaRepules(null)).toBe(false);
        // nincs .nav-kosar az oldalon
        expect(kosarbaRepules(kep)).toBe(false);
        expect(document.querySelector('.kosarba-repulo')).toBe(null);
    });
});

describe('oldalKulcs', () => {
    it('a rövid és a szép (slugos) cím ugyanaz az oldal', () => {
        const id = '6b169ada98b4fac2fb84c104';
        expect(oldalKulcs('/autok/' + id)).toBe('/autok/' + id);
        expect(oldalKulcs('/autok/bmw-e46-318ci-2001-' + id)).toBe('/autok/' + id);
        expect(oldalKulcs('/alkatreszek/kw-v3-futomu-' + id)).toBe('/alkatreszek/' + id);
    });

    it('más oldalaknál a cím maga a kulcs', () => {
        expect(oldalKulcs('/autok')).toBe('/autok');
        expect(oldalKulcs('/fiok')).toBe('/fiok');
        expect(oldalKulcs('/rendeles/VX-2026-00001')).toBe('/rendeles/VX-2026-00001');
    });
});

