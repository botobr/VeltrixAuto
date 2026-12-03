import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Csillagok from '../../components/Csillagok';
import Ikon from '../../components/Ikon';
import { apiKeres } from '../../lib/api';
import { formatDatumIdo } from '../../lib/auto';
import { alkatreszUrl } from '../../lib/webshop';

const STATUSZOK = [
    ['fuggo', 'Jóváhagyásra vár'],
    ['jovahagyva', 'Jóváhagyva'],
    ['elutasitva', 'Elutasítva'],
];

// a termékértékelések moderálása (csak admin)
const AdminErtekelesek = () => {
    const [statusz, setStatusz] = useState('fuggo');
    const [adat, setAdat] = useState(null);
    const [hiba, setHiba] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        apiKeres('/admin/ertekelesek?statusz=' + statusz, { signal: controller.signal })
            .then((data) => setAdat(data))
            .catch((error) => {
                if (error.name !== 'AbortError') {
                    setHiba(error.message);
                }
            });
        return () => controller.abort();
    }, [statusz]);

    // jóváhagyás vagy elutasítás után az értékelés kikerül ebből a listából
    const statuszValtas = async (ertekeles, ujStatusz) => {
        setHiba('');
        try {
            await apiKeres('/admin/ertekelesek/' + ertekeles._id, { method: 'PATCH', body: { statusz: ujStatusz } }, 'A mentés nem sikerült.');
            setAdat((elozo) => {
                const szamok = { ...elozo.szamok };
                szamok[ertekeles.statusz] = szamok[ertekeles.statusz] - 1;
                szamok[ujStatusz] = szamok[ujStatusz] + 1;
                return { ...elozo, szamok: szamok, ertekelesek: elozo.ertekelesek.filter((elem) => elem._id !== ertekeles._id) };
            });
        } catch (error) {
            setHiba(error.message);
        }
    };

    const torles = async (ertekeles) => {
        if (!window.confirm('Végleg törlöd ezt az értékelést?')) {
            return;
        }
        setHiba('');
        try {
            await apiKeres('/admin/ertekelesek/' + ertekeles._id, { method: 'DELETE' }, 'A törlés nem sikerült.');
            setAdat((elozo) => {
                const szamok = { ...elozo.szamok };
                szamok[ertekeles.statusz] = szamok[ertekeles.statusz] - 1;
                return { ...elozo, szamok: szamok, ertekelesek: elozo.ertekelesek.filter((elem) => elem._id !== ertekeles._id) };
            });
        } catch (error) {
            setHiba(error.message);
        }
    };

    const betoltve = adat && adat.statusz === statusz;

    return (
        <div className="admin-lista">
            <div className="admin-eszkoztar">
                <div className="szuro-csipek" role="group" aria-label="Szűrés státusz szerint">
                    {STATUSZOK.map(([ertek, cimke]) => (
                        <button key={ertek} type="button" className={statusz === ertek ? 'csip aktiv' : 'csip'} aria-pressed={statusz === ertek} onClick={() => setStatusz(ertek)}>
                            {cimke}{adat ? ' (' + (adat.szamok[ertek] || 0) + ')' : ''}
                        </button>
                    ))}
                </div>
                <p className="halvany">Az értékelés csak jóváhagyás után jelenik meg a termék oldalán.</p>
            </div>

            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
            {!betoltve && !hiba && <div className="betoltes"><span className="porgo" aria-hidden="true" /></div>}

            {betoltve && adat.ertekelesek.length === 0 && (
                <div className="allapot-doboz uveg"><h3>Nincs értékelés ebben a nézetben</h3></div>
            )}

            {betoltve && adat.ertekelesek.length > 0 && (
                <div className="erdeklodesek">
                    {adat.ertekelesek.map((e) => (
                        <article className="erdeklodes uveg admin-ertekeles" key={e._id}>
                            <header className="erdeklodes-fej">
                                {e.alkatresz ? (
                                    <Link className="erdeklodes-auto" to={alkatreszUrl(e.alkatresz)}>
                                        <span>{e.alkatresz.gyarto} {e.alkatresz.nev}</span>
                                    </Link>
                                ) : <span className="erdeklodes-auto"><small>(törölt termék)</small></span>}
                                <time dateTime={e.updatedAt}>{formatDatumIdo(e.updatedAt)}</time>
                            </header>
                            <div className="erdeklodes-szemely">
                                <Csillagok ertek={e.csillag} />
                                <strong>{e.nev}</strong>
                                {e.felhasznalo && <a href={'mailto:' + e.felhasznalo.email}><Ikon nev="level" meret={14} /> {e.felhasznalo.email}</a>}
                            </div>
                            <p className="erdeklodes-uzenet">{e.szoveg}</p>
                            <footer className="erdeklodes-lab">
                                {e.statusz !== 'jovahagyva' && (
                                    <button className="gomb gomb-fo gomb-kicsi" type="button" onClick={() => statuszValtas(e, 'jovahagyva')}>
                                        <Ikon nev="pipa" meret={14} /> Jóváhagyás
                                    </button>
                                )}
                                {e.statusz !== 'elutasitva' && (
                                    <button className="gomb gomb-uveg gomb-kicsi" type="button" onClick={() => statuszValtas(e, 'elutasitva')}>
                                        <Ikon nev="x" meret={14} /> Elutasítás
                                    </button>
                                )}
                                <button className="ikon-gomb" type="button" onClick={() => torles(e)} aria-label="Értékelés törlése"><Ikon nev="kuka" /></button>
                            </footer>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AdminErtekelesek;
