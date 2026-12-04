import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Desktop } from './desktop/Desktop';
import { Boot } from './desktop/Boot';
import './desktop/desktop.css';
import './apps/apps.css';
import './diag';

// Liga → escolhe o usuário (o save) → o desktop monta embaixo da intro, já
// com o save certo carregado pela engine → a intro some.
function App() {
  const [logado, setLogado] = useState(false);
  const [boot, setBoot] = useState(true);
  return (
    <>
      {logado && <Desktop />}
      {boot && <Boot onLogin={() => setLogado(true)} onFim={() => setBoot(false)} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
