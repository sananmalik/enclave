// Taaruf ka safha (/welcome): login ke baghair, server se kuch nahi mangwata. Kirdaar aur rang app wale hi hain.
import { createRoot } from 'react-dom/client';
import { startTheme } from './bits';
import { Page } from './Page';
import './welcome.css';

startTheme();
createRoot(document.getElementById('root')!).render(<Page />);
