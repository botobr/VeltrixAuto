import { useEffect, useRef, useState } from 'react';

// Mikroanimációk segédfüggvényei.
// Ha a felhasználó a gépén kikapcsolta a mozgást (prefers-reduced-motion), semmi sem animál.

// Kérte-e a felhasználó a csökkentett mozgást? (Ha a böngésző nem tudja megmondani, nem animálunk.)
export const mozgasCsokkentve = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return true;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

// Az oldal "kulcsa" az oldalátmenethez: az adatlapoknál csak az azonosító számít, így amikor
// a rövid címről (/autok/<id>) átirányítunk a szép címre (/autok/bmw-e46-...-<id>), az nem új oldal
// (különben az egész oldal újraépülne, és pl. az űrlapba beírt szöveg elveszne).
export const oldalKulcs = (pathname) => {
    return pathname.replace(/^(\/[^/]+\/).*?([a-f0-9]{24})$/i, '$1$2');
};

// lassuló mozgás: az elején gyors, a végén lassú
const lassulo = (t) => 1 - Math.pow(1 - t, 3);

// Egy szám „felpörgetése” a célértékig.
// - nullarol: az első megjelenéskor 0-ról indul (pl. a dashboardon); ha false, csak a változásnál animál (pl. a kosár végösszege)
// - idotartam: ezredmásodpercben
export const useSzamlalo = (cel, { nullarol = true, idotartam = 900 } = {}) => {
    const kezdo = nullarol ? 0 : cel;
    const [ertek, setErtek] = useState(kezdo);
    const honnan = useRef(kezdo);

    useEffect(() => {
        if (typeof cel !== 'number' || !Number.isFinite(cel) || mozgasCsokkentve()) {
            honnan.current = cel;
            return undefined;
        }
        const indulas = honnan.current;
        const kezdes = performance.now();
        let keret = requestAnimationFrame(function lepes(most) {
            const t = Math.min(1, (most - kezdes) / idotartam);
            setErtek(indulas + (cel - indulas) * lassulo(t));
            if (t < 1) {
                keret = requestAnimationFrame(lepes);
            } else {
                honnan.current = cel;
            }
        });
        return () => {
            cancelAnimationFrame(keret);
            honnan.current = cel;
        };
    }, [cel, idotartam]);

    // csökkentett mozgásnál (vagy ha nem szám) mindig a célértéket mutatjuk
    if (typeof cel !== 'number' || !Number.isFinite(cel) || mozgasCsokkentve()) {
        return cel;
    }
    return ertek;
};

// A termék képe „berepül” a fejléc kosár ikonjába, és a kosár ikon megpattan.
// A forrás egy kép (vagy bármilyen elem), ami a képernyőn látszik.
export const kosarbaRepules = (forras) => {
    if (!forras || mozgasCsokkentve()) {
        return false;
    }
    const kosar = document.querySelector('.nav-kosar');
    if (!kosar || typeof forras.animate !== 'function') {
        return false;
    }
    const honnan = forras.getBoundingClientRect();
    const hova = kosar.getBoundingClientRect();
    // ha a kosár ikon nem látszik (pl. összecsukott mobil menü), nincs hova repülni
    if (hova.width === 0 || honnan.width === 0) {
        return false;
    }

    const repulo = forras.cloneNode(true);
    repulo.className = 'kosarba-repulo';
    repulo.setAttribute('aria-hidden', 'true');
    repulo.removeAttribute('id');
    Object.assign(repulo.style, {
        position: 'fixed',
        left: honnan.left + 'px',
        top: honnan.top + 'px',
        width: honnan.width + 'px',
        height: honnan.height + 'px',
        margin: '0',
        zIndex: '1000',
        pointerEvents: 'none',
        objectFit: 'cover',
        borderRadius: '16px',
    });
    document.body.appendChild(repulo);

    const dx = hova.left + hova.width / 2 - (honnan.left + honnan.width / 2);
    const dy = hova.top + hova.height / 2 - (honnan.top + honnan.height / 2);
    const repules = repulo.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        // ívben repül: félúton egy kicsit feljebb van
        { transform: 'translate(' + dx * 0.55 + 'px, ' + (dy * 0.55 - 90) + 'px) scale(0.45)', opacity: 0.95, offset: 0.6 },
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.08)', opacity: 0.3 },
    ], { duration: 750, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' });

    repules.onfinish = () => {
        repulo.remove();
        kosar.animate([
            { transform: 'scale(1)' },
            { transform: 'scale(1.3) rotate(-8deg)' },
            { transform: 'scale(0.95) rotate(4deg)' },
            { transform: 'scale(1)' },
        ], { duration: 420, easing: 'ease-out' });
    };
    return true;
};
