import { createRoot } from 'react-dom/client';
import { Desktop } from './desktop/Desktop';
import './desktop/desktop.css';
import './apps/apps.css';

createRoot(document.getElementById('root')!).render(<Desktop />);
