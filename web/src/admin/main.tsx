// Admin ka portal (/admin). Chat app se alag banta hai (vite.config.ts, portal): chat kholne walon ko is ka koi hissa nahi utarna parta.
import { createRoot } from 'react-dom/client';
import './style/tokens.css';
import './style/base.css';
import './style/shell.css';
import './style/charts.css';
import './style/overview.css';
import './style/split.css';
import './style/pages.css';
import './style/files.css';
import './style/screens.css';
import { savedLook, wear } from './look';
import { Portal } from './Portal';

wear(savedLook());
createRoot(document.getElementById('root')!).render(<Portal />);
