import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Ikon from '../components/Ikon';
import TelephelyInfo from '../components/TelephelyInfo';
import { apiKeres } from '../lib/api';
import { CEG } from '../lib/ceg';
import { useSeo } from '../lib/useSeo';
import './Tartalom.css';

const ERTEKEK = [
    ['pajzs', 'Átvizsgált autók', 'Minden autót forgalomba helyezés előtt műszakilag átnézünk, előéletét a rendelkezésre álló dokumentumok alapján ellenőrizzük.'],
    ['szem', 'Őszinte adatlapok', 'Az ismert hibákat, sérüléseket is feltüntetjük – külön „Sérülés” képkategóriával, hogy ne a helyszínen érjen meglepetés.'],
    ['kulcs', 'Kényelmes ügyintézés', 'Finanszírozás, beszámítás, átírás és biztosítás egy helyen, egy kapcsolattartóval.'],
    ['szerviz', 'Vásárlás után is', 'Garanciális ügyekben és szervizelésben a vásárlás után is számíthatsz ránk.'],
];

// a napok angolul a Google-nek
const ANGOL_NAPOK = {
    hetfo: 'Monday',
    kedd: 'Tuesday',
    szerda: 'Wednesday',
    csutortok: 'Thursday',
    pentek: 'Friday',
    szombat: 'Saturday',
    vasarnap: 'Sunday',
};

// a telephely adatai a Google-nek (schema.org AutoDealer)
const telephelyStrukturaltAdat = (telephely) => {
    let geo;
    if (telephely.szelesseg !== null && telephely.szelesseg !== undefined) {
        geo = { '@type': 'GeoCoordinates', latitude: telephely.szelesseg, longitude: telephely.hosszusag };
    }

    // csak a nyitvatartási napok
    const nyitvatartas = [];
    for (const nap of telephely.nyitvatartas || []) {
        if (!nap.zarva) {
            nyitvatartas.push({
                '@type': 'OpeningHoursSpecification',
                dayOfWeek: ANGOL_NAPOK[nap.nap],
                opens: nap.nyitas,
                closes: nap.zaras,
            });
        }
    }

    return {
        '@type': 'AutoDealer',
        name: CEG.nev + ' – ' + telephely.nev,
        telephone: telephely.telefon || undefined,
        email: telephely.email || undefined,
        address: {
            '@type': 'PostalAddress',
            streetAddress: telephely.cim,
            addressLocality: telephely.varos,
            postalCode: telephely.iranyitoszam || undefined,
            addressRegion: telephely.megye,
            addressCountry: 'HU',
        },
        geo: geo,
        openingHoursSpecification: nyitvatartas,
    };
};

// a Rólunk oldal
const Rolunk = () => {
    const [telephelyek, setTelephelyek] = useState(null);
    const [adatlistaNyitva, setAdatlistaNyitva] = useState(false);

    let jsonLd;
    if (telephelyek && telephelyek.length > 0) {
        jsonLd = {
            '@context': 'https://schema.org',
            '@graph': telephelyek.map(telephelyStrukturaltAdat),
        };
    }

    useSeo({
        cim: 'Rólunk – telephelyek, nyitvatartás, elérhetőség',
        leiras: CEG.nev + ': bemutatkozás, telephelyek címe és nyitvatartása, telefonszám, e-mail.',
        utvonal: '/rolunk',
        jsonLd: jsonLd,
    });

    useEffect(() => {
        apiKeres('/telephelyek')
            .then((data) => setTelephelyek(data.telephelyek))
            .catch(() => setTelephelyek([]));
    }, []);

    return (
        <main className="oldal tartalom">
            <header className="tartalom-hero beuszas">
                <p className="felirat">Rólunk</p>
                <h1>Autókereskedés, <span className="gradiens-szoveg">ahogy mi szeretnénk vásárolni.</span></h1>
                <p>
                    A {CEG.nev} csapata azzal a céllal indult, hogy a használtautó-vásárlás átlátható és nyugodt
                    döntés legyen. Kevesebb, de gondosan kiválasztott autót kínálunk – mindegyikről részletes
                    adatlappal, valós képekkel és őszinte leírással.
                </p>
            </header>

            <section className="tartalom-szekcio auto-hirdetes-tajekoztato" aria-labelledby="auto-hirdetes-cim">
                <div className="uveg auto-hirdetes-doboz">
                    <span className="auto-hirdetes-ikon" aria-hidden="true"><Ikon nev="auto" meret={24} /></span>
                    <div className="auto-hirdetes-szoveg">
                        <p className="felirat">Autóhirdetés nálunk</p>
                        <h2 id="auto-hirdetes-cim">A hirdetést mi töltjük fel</h2>
                        <p>Ha nálunk szeretnéd hirdetni az autódat, a hirdetés összeállítását és feltöltését mi intézzük. Küldd el nekünk az alábbi adatokat és az autóról készült képeket.</p>
                        <button
                            className="auto-hirdetes-reszletek-gomb"
                            type="button"
                            aria-expanded={adatlistaNyitva}
                            aria-controls="auto-hirdetes-adatlista"
                            onClick={() => setAdatlistaNyitva((nyitva) => !nyitva)}
                        >
                            {adatlistaNyitva ? 'Adatlista bezárása' : 'Pontosan milyen adatokra van szükség?'}
                            <span aria-hidden="true">{adatlistaNyitva ? '−' : '+'}</span>
                        </button>
                        {adatlistaNyitva && (
                            <div className="auto-hirdetes-adatlista" id="auto-hirdetes-adatlista">
                                <p className="auto-hirdetes-kepek"><strong>Fényképek csatolása is szükséges.</strong> Küldj képeket az autó külsejéről, utasteréről, műszerfaláról, motorteréről, csomagteréről, valamint az esetleges sérülésekről.</p>
                                <div className="auto-hirdetes-adatcsoportok">
                                    <div><h3>Alapadatok</h3><p>Márka, modell, évjárat, vételár, kilométeróra-állás, kivitel (karosszéria), szín, származási hely.</p></div>
                                    <div><h3>Műszaki adatok</h3><p>Üzemanyag, sebességváltó, hajtás, teljesítmény, hengerűrtartalom, vegyes fogyasztás, CO₂-kibocsátás, ajtók és ülések száma.</p></div>
                                    <div><h3>Előélet és állapot</h3><p>Első forgalomba helyezés, műszaki vizsga érvényessége, korábbi tulajdonosok száma, garancia, szervizkönyv, sérülésmentesség, alvázszám (VIN).</p></div>
                                    <div><h3>Felszereltség és leírás</h3><p>Az autó extrái, felszereltsége, állapota, előélete, ismert hibái és minden fontos egyedi jellemzője.</p></div>
                                    <div><h3>Kapcsolat és megtekintés</h3><p>Kapcsolattartó neve és telefonszáma, valamint az autó megtekintési helye, ha van ilyen preferenciád.</p></div>
                                </div>
                            </div>
                        )}
                    </div>
                    <a className="gomb gomb-fo" href={'mailto:' + CEG.email + '?subject=' + encodeURIComponent('Autóhirdetés – járműadatok')}>Adatok elküldése e-mailben</a>
                </div>
            </section>

            <section className="tartalom-szekcio">
                <div className="ertek-racs">
                    {ERTEKEK.map(([ikon, cim, szoveg]) => (
                        <article className="uveg ertek" key={cim}>
                            <span className="ertek-ikon"><Ikon nev={ikon} meret={22} /></span>
                            <h2>{cim}</h2>
                            <p>{szoveg}</p>
                        </article>
                    ))}
                </div>
            </section>

            <section className="tartalom-szekcio" id="telephelyek" aria-labelledby="telephelyek-cim">
                <div className="szekcio-fejlec">
                    <div>
                        <p className="felirat">Telephelyek</p>
                        <h2 id="telephelyek-cim">Látogass meg minket</h2>
                    </div>
                </div>
                {telephelyek === null ? (
                    <div className="betoltes"><span className="porgo" aria-hidden="true" /></div>
                ) : telephelyek.length === 0 ? (
                    <p className="halvany">A telephelyek adatai hamarosan elérhetők.</p>
                ) : (
                    <div className="telephely-lista">
                        {telephelyek.map((t) => (
                            <article className="uveg telephely-kartya" key={t._id}>
                                <TelephelyInfo telephely={t} />
                                <Link className="szoveg-gomb" to={'/autok?telephely=' + t._id}>Az itt megtekinthető autók →</Link>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <section className="tartalom-szekcio">
                <div className="uveg kapcsolat-doboz">
                    <div>
                        <h2>Kérdésed van?</h2>
                        <p>Hívj minket nyitvatartási időben, vagy írj e-mailt – egy munkanapon belül válaszolunk.</p>
                    </div>
                    <div className="kapcsolat-gombok">
                        <a className="gomb gomb-fo" href={'tel:' + CEG.telefon.replace(/[^\d+]/g, '')}><Ikon nev="telefon" meret={16} /> {CEG.telefon}</a>
                        <a className="gomb gomb-uveg" href={'mailto:' + CEG.email}><Ikon nev="level" meret={16} /> {CEG.email}</a>
                    </div>
                </div>
                <dl className="cegadatok">
                    <div><dt>Cégnév</dt><dd>{CEG.jogiNev}</dd></div>
                    <div><dt>Székhely</dt><dd>{CEG.szekhely}</dd></div>
                    <div><dt>Cégjegyzékszám</dt><dd>{CEG.cegjegyzekszam}</dd></div>
                    <div><dt>Adószám</dt><dd>{CEG.adoszam}</dd></div>
                </dl>
            </section>
        </main>
    );
};

export default Rolunk;
