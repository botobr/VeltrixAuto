import { atlagSzoveg } from '../lib/webshop';
import Ikon from './Ikon';
import './Ertekelesek.css';

// 5 csillag, ebből annyi teli, amennyi az érték (kerekítve)
const Csillagok = ({ ertek, meret = 16 }) => {
    const teli = Math.round(ertek);
    const csillagok = [];
    for (let i = 1; i <= 5; i++) {
        let osztaly = 'csillag-ures';
        if (i <= teli) {
            osztaly = 'csillag-teli';
        }
        csillagok.push(<Ikon key={i} nev="csillag" meret={meret} kitoltes={i <= teli} className={osztaly} />);
    }
    return (
        <span className="csillagok" role="img" aria-label={'5-ből ' + atlagSzoveg(ertek) + ' csillag'}>
            {csillagok}
        </span>
    );
};

export default Csillagok;
