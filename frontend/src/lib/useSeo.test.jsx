import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useSeo } from './useSeo';

const meta = (attributum, kulcs) => {
    const elem = document.head.querySelector('meta[' + attributum + '="' + kulcs + '"]');
    return elem ? elem.getAttribute('content') : null;
};

afterEach(() => {
    document.head.innerHTML = '';
});

describe('useSeo (a mutációs teszt után)', () => {
    it('leírás nélkül az alap leírás kerül az Open Graph leírásba is, JSON-LD nélkül nincs script', () => {
        renderHook(() => useSeo({ cim: 'Rólunk' }));
        expect(meta('property', 'og:description')).toBe(meta('name', 'description'));
        expect(meta('property', 'og:description')).toMatch(/használt/);
        expect(document.head.querySelector('script[type="application/ld+json"]')).toBe(null);
    });

    it('ha a következő oldalon nincs kép vagy cím, a régi meta és canonical eltűnik', () => {
        const { rerender } = renderHook((props) => useSeo(props), { initialProps: { kep: 'https://kep.hu/a.jpg', utvonal: '/autok' } });
        expect(meta('property', 'og:image')).toBe('https://kep.hu/a.jpg');
        rerender({});
        expect(meta('property', 'og:image')).toBe(null);
        expect(document.head.querySelector('link[rel="canonical"]')).toBe(null);
    });
});

describe('useSeo', () => {
    it('beállítja a címet, a leírást, az Open Graph adatokat és a canonical linket', () => {
        renderHook(() => useSeo({ cim: 'Kínálat', leiras: 'Használt autók', utvonal: '/autok', kep: 'https://kep.hu/a.jpg' }));

        expect(document.title).toBe('Kínálat | Veltrix Autók');
        expect(meta('name', 'description')).toBe('Használt autók');
        expect(meta('property', 'og:title')).toBe('Kínálat | Veltrix Autók');
        expect(meta('property', 'og:image')).toBe('https://kep.hu/a.jpg');
        expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(window.location.origin + '/autok');
        expect(meta('name', 'robots')).toBe(null);
    });

    it('cím nélkül az alap cím, noindex esetén robots meta', () => {
        renderHook(() => useSeo({ noindex: true }));
        expect(document.title).toBe('Veltrix Autók – válogatott használt autók');
        expect(meta('name', 'robots')).toBe('noindex, nofollow');
        expect(document.head.querySelector('link[rel="canonical"]')).toBe(null);
    });

    it('a strukturált adatot (JSON-LD) beteszi, és az oldal elhagyásakor kiveszi', () => {
        const { unmount } = renderHook(() => useSeo({ cim: 'Autó', jsonLd: { '@type': 'Car', name: 'BMW' } }));

        const script = document.head.querySelector('script[type="application/ld+json"]');
        expect(JSON.parse(script.textContent)).toEqual({ '@type': 'Car', name: 'BMW' });

        unmount();
        expect(document.head.querySelector('script[type="application/ld+json"]')).toBe(null);
    });
});
