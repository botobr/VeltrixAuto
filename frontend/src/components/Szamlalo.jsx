import { useSzamlalo } from '../lib/animacio';
import { formatSzam } from '../lib/auto';

// Egy szám, ami megjelenéskor (vagy változáskor) „felpörög” a célértékig.
// formatum: hogyan írjuk ki (pl. forint), tizedes: hány tizedesjegyre kerekítünk animálás közben.
const Szamlalo = ({ ertek, formatum = formatSzam, tizedes = 0, nullarol = true, idotartam = 900 }) => {
    const aktualis = useSzamlalo(ertek, { nullarol, idotartam });
    if (typeof aktualis !== 'number') {
        return <>{aktualis}</>;
    }
    const szorzo = Math.pow(10, tizedes);
    return <>{formatum(Math.round(aktualis * szorzo) / szorzo)}</>;
};

export default Szamlalo;
