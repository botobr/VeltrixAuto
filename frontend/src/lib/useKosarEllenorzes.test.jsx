import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KosarProvider } from '../context/KosarProvider';
import { apiKeres } from './api';
import { useKosarEllenorzes } from './useKosarEllenorzes';

// a szervert nem hívjuk meg, az apiKeres kamu függvény lesz
vi.mock('./api', () => ({ apiKeres: vi.fn() }));

const kosarBeallitasa = (tetelek) => {
    localStorage.setItem('veltrix-kosar', JSON.stringify(tetelek));
};

afterEach(() => {
    localStorage.clear();
});

describe('useKosarEllenorzes', () => {
    it('üres kosárnál nem kérdezi meg a szervert', () => {
        const { result } = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        expect(result.current).toEqual({ adat: null, hiba: '', betolt: false, ures: true });
        expect(apiKeres).not.toHaveBeenCalled();
    });

    it('elküldi a kosarat és a választott módokat, majd visszaadja a szerver válaszát', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 2 }]);
        apiKeres.mockResolvedValue({ tetelek: [], hianyzo: [], osszegek: { vegosszeg: 1000 } });

        const { result } = renderHook(() => useKosarEllenorzes({ szallitasiMod: 'futar', fizetesiMod: 'utanvet' }), { wrapper: KosarProvider });
        expect(result.current.betolt).toBe(true);

        await waitFor(() => expect(result.current.betolt).toBe(false));
        expect(result.current.adat.osszegek.vegosszeg).toBe(1000);

        const [utvonal, opciok] = apiKeres.mock.calls[0];
        expect(utvonal).toBe('/kosar');
        expect(opciok.body).toEqual({ tetelek: [{ id: 'a1', mennyiseg: 2 }], szallitasiMod: 'futar', fizetesiMod: 'utanvet', kuponKod: '' });
    });

    it('a már nem kapható termékeket kiveszi a kosárból', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 1 }, { id: 'torolt', mennyiseg: 1 }]);
        apiKeres.mockResolvedValue({ tetelek: [], hianyzo: ['torolt'], osszegek: {} });

        renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });

        await waitFor(() => {
            expect(JSON.parse(localStorage.getItem('veltrix-kosar'))).toEqual([{ id: 'a1', mennyiseg: 1 }]);
        });
    });

    it('a szerver hibáját továbbadja', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 1 }]);
        apiKeres.mockRejectedValue(new Error('A kosár ellenőrzése nem sikerült.'));

        const { result } = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });

        await waitFor(() => expect(result.current.hiba).toBe('A kosár ellenőrzése nem sikerült.'));
        expect(result.current.betolt).toBe(false);
    });
});
