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
    it('üres kosárnál nem kérdezi meg a szervert', async () => {
        const { result } = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        expect(result.current).toEqual({ adat: null, hiba: '', betolt: false, ures: true });
        // a kérés 200 ms késleltetéssel menne el, ezért ennél tovább várunk (ezt a mutációs teszt mutatta meg)
        await new Promise((resolve) => setTimeout(resolve, 300));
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

    // a mutációs teszt által talált hiányok
    it('nem üres kosárnál az ures hamis, és ha a kérést megszakítják (AbortError), nincs hibaüzenet', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 1 }]);
        const megszakitva = new Error('megszakítva');
        megszakitva.name = 'AbortError';
        apiKeres.mockRejectedValue(megszakitva);

        const { result } = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        expect(result.current.ures).toBe(false);
        await waitFor(() => expect(apiKeres).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(result.current.hiba).toBe('');
        expect(result.current.betolt).toBe(true);
    });

    it('az oldal elhagyásakor a kérést megszakítja, és ha még nem indult el, el sem küldi', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 1 }]);
        apiKeres.mockResolvedValue({ tetelek: [], hianyzo: [], osszegek: {} });

        // azonnal elhagyja: a 200 ms várakozás miatt a kérés el sem indul
        const elso = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        elso.unmount();
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(apiKeres).not.toHaveBeenCalled();

        // ha már elindult, a jelzés (signal) megszakítottra vált
        const masodik = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        await waitFor(() => expect(apiKeres).toHaveBeenCalled());
        const { signal } = apiKeres.mock.calls[0][1];
        expect(signal.aborted).toBe(false);
        masodik.unmount();
        expect(signal.aborted).toBe(true);
    });

    it('ha minden termék kapható, nem vesz ki semmit a kosárból', async () => {
        kosarBeallitasa([{ id: 'a1', mennyiseg: 2 }]);
        apiKeres.mockResolvedValue({ tetelek: [], hianyzo: [], osszegek: {} });
        const { result } = renderHook(() => useKosarEllenorzes(), { wrapper: KosarProvider });
        await waitFor(() => expect(result.current.betolt).toBe(false));
        expect(JSON.parse(localStorage.getItem('veltrix-kosar'))).toEqual([{ id: 'a1', mennyiseg: 2 }]);
    });
});
