// Admin ka portal (/admin). Chat app se alag banta hai (vite.config.ts, portal): chat kholne walon ko is ka koi hissa nahi utarna parta.
import { createRoot } from 'react-dom/client';
import './admin.css';
import { Portal } from './Portal';

let theme = localStorage.getItem('baithak.theme'); // chat app mein chuna hua
try { theme = JSON.parse(localStorage.getItem('enclave.admin.theme')!) ?? theme; } catch { /* portal mein kuch nahi chuna */ }
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
createRoot(document.getElementById('root')!).render(<Portal />);
