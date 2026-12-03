import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFelhasznalo } from '../context/felhasznalo';
import { apiKeres } from '../lib/api';
import Ikon from './Ikon';
import './Ertekelesek.css';

// "Értesíts, ha újra kapható" űrlap az elfogyott termék oldalán
const KeszletErtesito = ({ alkatresz }) => {
    const { felhasznalo } = useFelhasznalo();
    // ha be van jelentkezve, a saját e-mail címét írjuk be előre
    const [email, setEmail] = useState(felhasznalo ? felhasznalo.email : '');
    const [uzenet, setUzenet] = useState('');
    const [hiba, setHiba] = useState('');
    const [kuldes, setKuldes] = useState(false);

    const feliratkozas = async (event) => {
        event.preventDefault();
        setHiba('');
        setKuldes(true);
        try {
            const data = await apiKeres('/alkatreszek/' + alkatresz._id + '/ertesites', { method: 'POST', body: { email: email } }, 'A feliratkozás nem sikerült.');
            setUzenet(data.uzenet);
        } catch (error) {
            setHiba(error.message);
        }
        setKuldes(false);
    };

    if (uzenet) {
        return (
            <p className="uzenet uzenet-siker keszlet-ertesito-kesz" role="status">
                <Ikon nev="pipa" meret={15} /> {uzenet}
            </p>
        );
    }

    return (
        <form className="keszlet-ertesito" onSubmit={feliratkozas}>
            <p className="keszlet-ertesito-cim"><Ikon nev="harang" meret={16} /> <strong>Értesíts, ha újra kapható</strong></p>
            <label className="mezo">
                <span>E-mail cím</span>
                <span className="kupon-sor">
                    <input className="bemenet" type="email" required maxLength={120} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <button className="gomb gomb-uveg gomb-kicsi" type="submit" disabled={kuldes || !email.trim()}>{kuldes ? 'Küldés…' : 'Kérem'}</button>
                </span>
            </label>
            <p className="keszlet-ertesito-info">
                Egyszer írunk, amint újra lesz készleten, utána töröljük a címet. <Link to="/adatkezeles">Adatkezelés</Link>
            </p>
            {hiba && <p className="uzenet uzenet-hiba" role="alert">{hiba}</p>}
        </form>
    );
};

export default KeszletErtesito;
