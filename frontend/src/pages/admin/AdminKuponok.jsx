import { useEffect, useState } from 'react';
import Ikon from '../../components/Ikon';
import { apiKeres } from '../../lib/api';
import { formatDatum } from '../../lib/auto';
import { ft } from '../../lib/webshop';

const uresKupon = () => {
    return { kod: '', leiras: '', tipus: 'szazalek', ertek: '', minRendeles: '', maxFelhasznalas: '', ervenyesTol: '', ervenyesIg: '' };
};

// a kedvezmény szövegesen, pl. "10%" vagy "5 000 Ft"
const kedvezmenySzoveg = (kupon) => {
    if (kupon.tipus === 'szazalek') {
        return kupon.ertek + '%';
    }
    return ft(kupon.ertek);
};

// mettől meddig érvényes
const ervenyessegSzoveg = (kupon) => {
    if (!kupon.ervenyesTol && !kupon.ervenyesIg) {
        return 'Nincs korlát';
    }
    const tol = kupon.ervenyesTol ? formatDatum(kupon.ervenyesTol) : '…';
    const ig = kupon.ervenyesIg ? formatDatum(kupon.ervenyesIg) : '…';
    return tol + ' – ' + ig;
};

// új kupon űrlap
const UjKupon = ({ onLetrehozva, onMegse }) => {
    const [adatok, setAdatok] = useState(uresKupon());
    const [hiba, setHiba] = useState('');
    const [mentes, setMentes] = useState(false);

    const beallit = (mezo) => (event) => {
        setAdatok((elozo) => ({ ...elozo, [mezo]: event.target.value }));
    };

    const kuldes = async (event) => {
        event.preventDefault();
        setHiba('');
        setMentes(true);
        const torzs = {
            ...adatok,
            ertek: Number(adatok.ertek),
            minRendeles: adatok.minRendeles === '' ? 0 : Number(adatok.minRendeles),
            maxFelhasznalas: adatok.maxFelhasznalas === '' ? null : Number(adatok.maxFelhasznalas),
        };
        try {
            const data = await apiKeres('/admin/kuponok', { method: 'POST', body: torzs }, 'A kupon mentése nem sikerült.');
            onLetrehozva(data.kupon);
        } catch (error) {
            setHiba(error.message);
            setMentes(false);
        }
    };

    return (
        <form className="uveg admin-urlap" onSubmit={kuldes}>
            <h3>Új kupon</h3>
            <div className="admin-urlap-racs">
                <label className="mezo"><span>Kód</span>
                    <input className="bemenet" required maxLength={30} placeholder="pl. TAVASZ10" value={adatok.kod} onChange={beallit('kod')} />
                </label>
                <label className="mezo"><span>Leírás <small>(a vevő is látja)</small></span>
                    <input className="bemenet" maxLength={200} placeholder="pl. Tavaszi akció" value={adatok.leiras} onChange={beallit('leiras')} />
                </label>
                <label className="mezo"><span>Kedvezmény típusa</span>
                    <select className="bemenet" value={adatok.tipus} onChange={beallit('tipus')}>
                        <option value="szazalek">Százalék (%)</option>
                        <option value="osszeg">Fix összeg (Ft)</option>
                    </select>
                </label>
                <label className="mezo"><span>Kedvezmény {adatok.tipus === 'szazalek' ? '(%)' : '(Ft)'}</span>
                    <input className="bemenet" type="number" required min={1} max={adatok.tipus === 'szazalek' ? 90 : undefined} step={1}
                        value={adatok.ertek} onChange={beallit('ertek')} />
                </label>
                <label className="mezo"><span>Minimális rendelés (Ft) <small>(üresen: nincs)</small></span>
                    <input className="bemenet" type="number" min={0} step={1} value={adatok.minRendeles} onChange={beallit('minRendeles')} />
                </label>
                <label className="mezo"><span>Hányszor használható <small>(üresen: korlátlanul)</small></span>
                    <input className="bemenet" type="number" min={1} step={1} value={adatok.maxFelhasznalas} onChange={beallit('maxFelhasznalas')} />
                </label>
                <label className="mezo"><span>Érvényes ettől</span>
                    <input className="bemenet" type="date" value={adatok.ervenyesTol} onChange={beallit('ervenyesTol')} />
                </label>
                <label className="mezo"><span>Érvényes eddig</span>
                    <input className="bemenet" type="date" value={adatok.ervenyesIg} onChange={beallit('ervenyesIg')} />
                </label>
            </div>
            <p className="admin-sugo">A kedvezmény a termékek árából jön le (a szállításból nem). Egy rendeléshez egy kupon használható.</p>
            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
            <div className="admin-urlap-gombok">
                <button className="gomb gomb-uveg" type="button" onClick={onMegse}>Mégse</button>
                <button className="gomb gomb-fo" type="submit" disabled={mentes}>{mentes ? 'Mentés…' : 'Létrehozás'}</button>
            </div>
        </form>
    );
};

// kuponok kezelése (csak admin)
const AdminKuponok = () => {
    const [kuponok, setKuponok] = useState(null);
    const [uj, setUj] = useState(false);
    const [hiba, setHiba] = useState('');

    useEffect(() => {
        apiKeres('/admin/kuponok')
            .then((data) => setKuponok(data.kuponok))
            .catch((error) => setHiba(error.message));
    }, []);

    const letrehozva = (kupon) => {
        setKuponok((elozo) => [kupon, ...elozo]);
        setUj(false);
    };

    const aktivValtas = async (kupon, aktiv) => {
        setHiba('');
        try {
            const data = await apiKeres('/admin/kuponok/' + kupon._id, { method: 'PATCH', body: { aktiv: aktiv } }, 'A módosítás nem sikerült.');
            setKuponok((elozo) => elozo.map((elem) => (elem._id === kupon._id ? data.kupon : elem)));
        } catch (error) {
            setHiba(error.message);
        }
    };

    const torles = async (kupon) => {
        if (!window.confirm('Törlöd a(z) ' + kupon.kod + ' kupont? A korábbi rendelésekben a kód megmarad.')) {
            return;
        }
        try {
            await apiKeres('/admin/kuponok/' + kupon._id, { method: 'DELETE' }, 'A törlés nem sikerült.');
            setKuponok((elozo) => elozo.filter((elem) => elem._id !== kupon._id));
        } catch (error) {
            setHiba(error.message);
        }
    };

    if (!kuponok) {
        if (hiba) {
            return <p className="uzenet uzenet-hiba">{hiba}</p>;
        }
        return <div className="betoltes"><span className="porgo" aria-hidden="true" /></div>;
    }

    return (
        <div className="admin-lista">
            {uj ? (
                <UjKupon onLetrehozva={letrehozva} onMegse={() => setUj(false)} />
            ) : (
                <div className="admin-eszkoztar">
                    <p className="halvany">A vevők a kosárban válthatják be a kuponkódot.</p>
                    <button className="gomb gomb-fo gomb-kicsi" type="button" onClick={() => setUj(true)}><Ikon nev="plusz" meret={15} /> Új kupon</button>
                </div>
            )}
            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}

            {kuponok.length === 0 && !uj && (
                <div className="allapot-doboz uveg"><h3>Még nincs kupon</h3><p>Hozz létre egyet az „Új kupon” gombbal.</p></div>
            )}

            {kuponok.length > 0 && (
                <div className="uveg admin-tabla-tarto">
                    <table className="admin-tabla">
                        <thead>
                            <tr>
                                <th scope="col">Kód</th><th scope="col">Kedvezmény</th><th scope="col">Min. rendelés</th>
                                <th scope="col">Érvényes</th><th scope="col">Felhasználva</th><th scope="col">Aktív</th>
                                <th scope="col"><span className="sr-only">Művelet</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {kuponok.map((kupon) => (
                                <tr key={kupon._id} className={kupon.aktiv ? '' : 'sor-rejtett'}>
                                    <td><strong>{kupon.kod}</strong>{kupon.leiras && <><br /><small className="halvany">{kupon.leiras}</small></>}</td>
                                    <td>{kedvezmenySzoveg(kupon)}</td>
                                    <td>{kupon.minRendeles > 0 ? ft(kupon.minRendeles) : '–'}</td>
                                    <td>{ervenyessegSzoveg(kupon)}</td>
                                    <td>{kupon.felhasznalva}{kupon.maxFelhasznalas !== null && ' / ' + kupon.maxFelhasznalas}</td>
                                    <td>
                                        <label className="kapcsolo-sor">
                                            <input type="checkbox" checked={kupon.aktiv} aria-label={kupon.kod + ' aktív'} onChange={(e) => aktivValtas(kupon, e.target.checked)} />
                                            <span className="kapcsolo" aria-hidden="true" />
                                        </label>
                                    </td>
                                    <td>
                                        <button className="ikon-gomb" type="button" onClick={() => torles(kupon)} aria-label={kupon.kod + ' törlése'}><Ikon nev="kuka" /></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default AdminKuponok;
