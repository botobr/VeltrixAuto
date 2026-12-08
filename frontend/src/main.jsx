import { createRoot } from 'react-dom/client';
// a betűtípusokat a saját oldalunkról töltjük be (@fontsource), nem a Google Fonts-ról:
// gyorsabb (nincs külön szerver), és a látogató IP-címe sem jut el a Google-hoz
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './index.css';
import './animaciok.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);