import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useFelhasznalo } from '../context/felhasznalo';
import { apiKeres } from '../lib/api';
import { formatDatum } from '../lib/auto';
import { atlagSzoveg } from '../lib/webshop';
import Csillagok from './Csillagok';
import Ikon from './Ikon';
import Szamlalo from './Szamlalo';
import './Ertekelesek.css';

const STATUSZ_SZOVEG = {
    fuggo: 'Jóváhagyásra vár',
    jovahagyva: 'Megjelent',
    elutasitva: 'Nem jelent meg (elutasítva)',
};

// értékelés írása vagy módosítása
const ErtekelesUrlap = ({ alkatreszId, sajat, onMentve, onMegse }) => {
    const [csillag, setCsillag] = useState(sajat ? sajat.csillag : 0);
    const [szoveg, setSzoveg] = useState(sajat ? sajat.szoveg : '');
    const [hiba, setHiba] = useState('');
    const [mentes, setMentes] = useState(false);

    const kuldes = async (event) => {
        event.preventDefault();
        if (csillag === 0) {
            setHiba('Válassz 1 és 5 csillag között.');
            return;
        }
        setHiba('');
        setMentes(true);
        try {
            await apiKeres('/alkatreszek/' + alkatreszId + '/ertekelesek', { method: 'POST', body: { csillag: csillag, szoveg: szoveg } }, 'Az értékelés mentése nem sikerült.');
            onMentve();
        } catch (error) {
            setHiba(error.message);
            setMentes(false);
        }
    };

    const csillagok = [];
    for (let i = 1; i <= 5; i++) {
        csillagok.push(
            <label key={i} className={i <= csillag ? 'aktiv' : ''}>
                <input className="sr-only" type="radio" name="csillag" value={i} checked={csillag === i} onChange={() => setCsillag(i)} />
                <Ikon nev="csillag" meret={28} kitoltes={i <= csillag} />
                <span className="sr-only">{i} csillag</span>
            </label>,
        );
    }

    return (
        <form className="ertekeles-urlap uveg" onSubmit={kuldes}>
            <h3>{sajat ? 'Értékelésed módosítása' : 'Értékeld a terméket'}</h3>
            <fieldset className="csillag-valaszto">
                <legend>Hány csillagot adsz?</legend>
                <div>{csillagok}</div>
            </fieldset>
            <label className="mezo">
                <span>Véleményed <small>(10–1000 karakter)</small></span>
                <textarea className="bemenet" rows={4} required minLength={10} maxLength={1000} value={szoveg} onChange={(e) => setSzoveg(e.target.value)} />
            </label>
            <p className="ertekeles-info">A véleményed a neved rövidítésével (pl. „Kovács B.”) jelenik meg, miután jóváhagytuk.</p>
            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
            <div className="ertekeles-gombok">
                {onMegse && <button className="gomb gomb-uveg" type="button" onClick={onMegse}>Mégse</button>}
                <button className="gomb gomb-fo" type="submit" disabled={mentes}>{mentes ? 'Küldés…' : 'Értékelés küldése'}</button>
            </div>
        </form>
    );
};

// a bejelentkezett vevő saját értékelése
const SajatErtekeles = ({ sajat, irhat, onModositas, onTorles }) => {
    return (
        <div className={'ertekeles-sajat uveg ertekeles-' + sajat.statusz}>
            <p className="ertekeles-sajat-cim">
                <strong>A te értékelésed</strong>
                <span className="ertekeles-statusz">{STATUSZ_SZOVEG[sajat.statusz]}</span>
            </p>
            <Csillagok ertek={sajat.csillag} />
            <p className="ertekeles-szoveg">{sajat.szoveg}</p>
            <div className="ertekeles-gombok">
                {irhat && <button className="gomb gomb-uveg gomb-kicsi" type="button" onClick={onModositas}><Ikon nev="szerkeszt" meret={14} /> Módosítás</button>}
                <button className="gomb gomb-uveg gomb-kicsi" type="button" onClick={onTorles}><Ikon nev="kuka" meret={14} /> Törlés</button>
            </div>
        </div>
    );
};

// a termékoldal "Vélemények" része
const Ertekelesek = ({ alkatresz }) => {
    const { felhasznalo } = useFelhasznalo();
    const location = useLocation();
    const [adat, setAdat] = useState(null);
    const [hiba, setHiba] = useState('');
    const [szerkesztes, setSzerkesztes] = useState(false);
    const [frissites, setFrissites] = useState(0);
    const [uzenet, setUzenet] = useState('');

    // ha be- vagy kijelentkezik, újra lekérjük (a saját értékelés miatt)
    const felhasznaloEmail = felhasznalo ? felhasznalo.email : null;

    useEffect(() => {
        const controller = new AbortController();
        apiKeres('/alkatreszek/' + alkatresz._id + '/ertekelesek', { signal: controller.signal }, 'A vélemények betöltése nem sikerült.')
            .then((data) => {
                setAdat(data);
                setHiba('');
            })
            .catch((error) => {
                if (error.name !== 'AbortError') {
                    setHiba(error.message);
                }
            });
        return () => controller.abort();
    }, [alkatresz._id, felhasznaloEmail, frissites]);

    const mentve = () => {
        setSzerkesztes(false);
        setUzenet('Köszönjük! Az értékelésed jóváhagyás után jelenik meg.');
        setFrissites((elozo) => elozo + 1);
    };

    const torles = async () => {
        if (!window.confirm('Biztosan törlöd az értékelésedet?')) {
            return;
        }
        try {
            await apiKeres('/alkatreszek/' + alkatresz._id + '/ertekelesek', { method: 'DELETE' }, 'A törlés nem sikerült.');
            setUzenet('Az értékelésedet töröltük.');
            setFrissites((elozo) => elozo + 1);
        } catch (error) {
            setHiba(error.message);
        }
    };

    let sajatResz = null;
    if (adat) {
        if (adat.sajat && !szerkesztes) {
            sajatResz = <SajatErtekeles sajat={adat.sajat} irhat={adat.irhat} onModositas={() => { setUzenet(''); setSzerkesztes(true); }} onTorles={torles} />;
        } else if (adat.irhat) {
            sajatResz = (
                <ErtekelesUrlap
                    key={adat.sajat ? adat.sajat.updatedAt : 'uj'}
                    alkatreszId={alkatresz._id}
                    sajat={adat.sajat}
                    onMentve={mentve}
                    onMegse={adat.sajat ? () => setSzerkesztes(false) : null}
                />
            );
        } else if (!adat.bejelentkezve) {
            sajatResz = (
                <p className="ertekeles-info">
                    Értékelést a termék vásárlói írhatnak.{' '}
                    <Link to="/belepes" state={{ from: location.pathname, uzenet: 'Az értékeléshez jelentkezz be.' }}>Jelentkezz be</Link>, ha már megvetted.
                </p>
            );
        } else {
            sajatResz = <p className="ertekeles-info">Értékelést az írhat, aki megvásárolta és már átvette a terméket.</p>;
        }
    }

    return (
        <section className="reszletek-blokk" id="ertekelesek" aria-labelledby="ertekelesek-cim">
            <h2 id="ertekelesek-cim">Vélemények</h2>

            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
            {!adat && !hiba && <div className="betoltes"><span className="porgo" aria-hidden="true" /></div>}

            {adat && (
                <div className="ertekelesek">
                    {adat.darab > 0 ? (
                        <div className="ertekeles-osszegzes uveg">
                            <div className="ertekeles-atlag">
                                <strong><Szamlalo ertek={adat.atlag} formatum={atlagSzoveg} tizedes={1} /></strong>
                                <Csillagok ertek={adat.atlag} meret={18} />
                                <span>{adat.darab} értékelés</span>
                            </div>
                            <ul className="ertekeles-eloszlas" aria-label="Értékelések csillagonként">
                                {adat.eloszlas.map((sor) => (
                                    <li key={sor.csillag}>
                                        <span>{sor.csillag} csillag</span>
                                        <span className="eloszlas-sav" aria-hidden="true">
                                            <span style={{ width: Math.round((sor.db / adat.darab) * 100) + '%' }} />
                                        </span>
                                        <span>{sor.db}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <p className="ertekeles-info">Erről a termékről még nincs értékelés.</p>
                    )}

                    {uzenet && <p className="uzenet uzenet-siker" role="status">{uzenet}</p>}
                    {sajatResz}

                    {adat.ertekelesek.length > 0 && (
                        <ul className="ertekeles-lista">
                            {adat.ertekelesek.map((ertekeles) => (
                                <li className="ertekeles uveg" key={ertekeles._id}>
                                    <div className="ertekeles-fej">
                                        <Csillagok ertek={ertekeles.csillag} meret={15} />
                                        <strong>{ertekeles.nev}</strong>
                                        <time dateTime={ertekeles.createdAt}>{formatDatum(ertekeles.createdAt)}</time>
                                    </div>
                                    <p className="ertekeles-szoveg">{ertekeles.szoveg}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
};

export default Ertekelesek;
