import { useState } from 'react';
import { mozgasCsokkentve } from '../lib/animacio';
import { Link } from 'react-router-dom';
import Ikon from '../components/Ikon';
import Szamlalo from '../components/Szamlalo';
import { useKosar } from '../context/kosar';
import { kepMeret } from '../lib/auto';
import { useKosarEllenorzes } from '../lib/useKosarEllenorzes';
import { useSeo } from '../lib/useSeo';
import { alkatreszUrl, ft } from '../lib/webshop';
import './Webshop.css';

// a rendelés összegei (a kosárban, a pénztárban és a visszaigazoláson is ezt használjuk)
export const Osszesito = ({ osszegek, kuponKod = null, szallitasKivalasztva = false, children }) => {
    let szallitas = 'a pénztárban';
    if (szallitasKivalasztva) {
        if (osszegek.szallitas) {
            szallitas = ft(osszegek.szallitas);
        } else {
            szallitas = 'Ingyenes';
        }
    }

    return (
        <dl className="osszesito">
            <div><dt>Termékek</dt><dd>{ft(osszegek.termekek)}</dd></div>
            {osszegek.kedvezmeny > 0 && (
                <div className="osszesito-kedvezmeny">
                    <dt>Kedvezmény{kuponKod && <> ({kuponKod})</>}</dt>
                    <dd>−{ft(osszegek.kedvezmeny)}</dd>
                </div>
            )}
            <div>
                <dt>Szállítás</dt>
                <dd>{szallitas}</dd>
            </div>
            {osszegek.kezelesiDij > 0 && <div><dt>Kezelési díj</dt><dd>{ft(osszegek.kezelesiDij)}</dd></div>}
            <div className="osszesito-vegosszeg"><dt>Fizetendő</dt><dd><Szamlalo ertek={osszegek.vegosszeg} formatum={ft} nullarol={false} idotartam={500} /></dd></div>
            {children}
        </dl>
    );
};

// Kuponkód beváltása. A kódot a kosárban tároljuk, a szerver ellenőrzi és számolja a kedvezményt.
const KuponMezo = ({ kupon, kuponHiba }) => {
    const { kuponKod, setKuponKod } = useKosar();
    const [beirt, setBeirt] = useState('');

    const bevaltas = (event) => {
        event.preventDefault();
        setKuponKod(beirt.trim().toUpperCase());
    };

    const torles = () => {
        setKuponKod('');
        setBeirt('');
    };

    // beváltott kupon
    if (kupon) {
        return (
            <div className="kupon-bevaltva" role="status">
                <span><Ikon nev="pipa" meret={15} /> Kupon: <strong>{kupon.kod}</strong>{kupon.leiras && <small> – {kupon.leiras}</small>}</span>
                <button className="szoveg-gomb" type="button" onClick={torles}>Eltávolítás</button>
            </div>
        );
    }

    return (
        <form className="kupon-urlap" onSubmit={bevaltas}>
            <label className="mezo">
                <span>Kuponkód</span>
                <span className="kupon-sor">
                    <input className="bemenet" maxLength={30} autoComplete="off" value={beirt} onChange={(e) => setBeirt(e.target.value)} placeholder="pl. TAVASZ10" />
                    <button className="gomb gomb-uveg gomb-kicsi" type="submit" disabled={!beirt.trim()}>Beváltás</button>
                </span>
            </label>
            {kuponKod && kuponHiba && (
                <p className="uzenet uzenet-hiba" role="alert">
                    {kuponHiba} <button className="szoveg-gomb" type="button" onClick={torles}>Törlés</button>
                </p>
            )}
        </form>
    );
};

// a kosár oldal
const Kosar = () => {
    const { mennyisegBeallitas, eltavolitas } = useKosar();
    // a törlés alatt álló tétel (elhalványul, mielőtt eltűnik)
    const [tavozo, setTavozo] = useState(null);

    const torlesAnimacioval = (id) => {
        if (mozgasCsokkentve()) {
            eltavolitas(id);
            return;
        }
        setTavozo(id);
        setTimeout(() => {
            eltavolitas(id);
            setTavozo(null);
        }, 220);
    };
    const { adat, hiba, betolt, ures } = useKosarEllenorzes();
    useSeo({ cim: 'Kosár', noindex: true });

    if (ures) {
        return (
            <main className="oldal kosar-oldal">
                <div className="allapot-doboz uveg">
                    <span className="allapot-ikon" aria-hidden="true"><Ikon nev="kosar" meret={22} /></span>
                    <h1>A kosarad üres</h1>
                    <p>Nézz körül a tuning alkatrészek között – szűrhetsz az autód típusára is.</p>
                    <Link className="gomb gomb-fo" to="/alkatreszek">Tuning alkatrészek</Link>
                </div>
            </main>
        );
    }
    if (!adat) {
        if (hiba) {
            return <main className="oldal"><p className="uzenet uzenet-hiba" role="alert">{hiba}</p></main>;
        }
        return <main className="betoltes" aria-live="polite"><span className="porgo" aria-hidden="true" />Kosár betöltése…</main>;
    }

    // mennyi hiányzik még az ingyenes szállításhoz
    let hianyzikIngyeneshez = 0;
    const futar = adat.szallitasiModok.find((mod) => mod.kulcs === 'futar');
    if (futar && futar.ingyenesHatar) {
        hianyzikIngyeneshez = futar.ingyenesHatar - adat.osszegek.termekek;
    }

    return (
        <main className="oldal kosar-oldal">
            <header className="webshop-fejlec">
                <p className="felirat">Webshop</p>
                <h1>Kosár</h1>
            </header>

            <div className={betolt ? 'webshop-elrendezes webshop-tolt' : 'webshop-elrendezes'} aria-busy={betolt}>
                <section className="uveg kosar-tetelek" aria-label="Kosár tételei">
                    {adat.tetelek.map((t) => (
                        <article key={t.id} className={'kosar-tetel' + (t.hiba ? ' kosar-tetel-hiba' : '') + (tavozo === t.id ? ' tavozik' : '')}>
                            {/* a kép ugyanoda visz, mint a név, ezért a felolvasó és a Tab átugorja */}
                            <Link to={alkatreszUrl(t)} className="kosar-kep" tabIndex={-1} aria-hidden="true">
                                {t.kep ? <img src={kepMeret(t.kep, 200)} alt="" /> : <span>VELTRIX</span>}
                            </Link>
                            <div className="kosar-tetel-fo">
                                <p className="auto-marka">{t.gyarto} · {t.cikkszam}</p>
                                <Link to={alkatreszUrl(t)} className="kosar-tetel-nev">{t.nev}</Link>
                                <p className="kosar-egysegar">
                                    {t.egysegar < t.ar && <s>{ft(t.ar)}</s>} {ft(t.egysegar)} / db
                                </p>
                                {t.hiba && <p className="kosar-hiba" role="alert"><Ikon nev="x" meret={14} /> {t.hiba}</p>}
                            </div>
                            <div className="kosar-tetel-vezerlok">
                                <div className="mennyiseg" role="group" aria-label={t.nev + ' mennyisége'}>
                                    <button type="button" className="ikon-gomb" aria-label="Eggyel kevesebb" onClick={() => mennyisegBeallitas(t.id, t.mennyiseg - 1)}>
                                        <Ikon nev="minusz" meret={16} />
                                    </button>
                                    <span className="mennyiseg-ertek" aria-live="polite">{t.mennyiseg}</span>
                                    <button type="button" className="ikon-gomb" aria-label="Eggyel több" disabled={t.mennyiseg >= t.keszlet}
                                        onClick={() => mennyisegBeallitas(t.id, t.mennyiseg + 1)}>
                                        <Ikon nev="plusz" meret={16} />
                                    </button>
                                </div>
                                <strong className="kosar-sorosszeg">{ft(t.sorosszeg)}</strong>
                                <button type="button" className="szoveg-gomb kosar-torles" onClick={() => torlesAnimacioval(t.id)}>Eltávolítás</button>
                            </div>
                        </article>
                    ))}
                </section>

                <aside className="uveg webshop-oldalsav">
                    <h2>Összesítés</h2>
                    <Osszesito osszegek={adat.osszegek} kuponKod={adat.kupon ? adat.kupon.kod : null} />
                    <KuponMezo kupon={adat.kupon} kuponHiba={adat.kuponHiba} />
                    {hianyzikIngyeneshez > 0 && (
                        <p className="ingyenes-szallitas">Még <strong>{ft(hianyzikIngyeneshez)}</strong> és ingyenes a házhozszállítás!</p>
                    )}
                    {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
                    {adat.rendelheto
                        ? <Link className="gomb gomb-fo" to="/penztar">Tovább a pénztárhoz <Ikon nev="jobbra" meret={16} /></Link>
                        : <p className="uzenet uzenet-hiba">A pirossal jelölt tételek mennyiségét csökkentsd, vagy töröld őket a rendeléshez.</p>}
                    <Link className="szoveg-gomb" to="/alkatreszek">← Vásárlás folytatása</Link>
                </aside>
            </div>
        </main>
    );
};

export default Kosar;
