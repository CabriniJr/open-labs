import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Desktop } from './desktop/Desktop';
import { Boot } from './desktop/Boot';
import './desktop/desktop.css';
import './apps/apps.css';
import './tema.css';
import { iniciarTema } from './tema';
import './diag';
import { Celular } from './celular/Celular';

iniciarTema();

// o app do Android no celular abre com ?celular: o jogo em pé, com o teclado embutido
// o tablet abre com ?pc: a interface do PC, mesmo que o aparelho já tenha
// guardado o modo celular
const q = new URLSearchParams(location.search);
if (q.has('pc')) localStorage.removeItem('sj-celular');
const celular = !q.has('pc') && (q.has('celular') || localStorage.getItem('sj-celular') === '1');
if (celular) localStorage.setItem('sj-celular', '1');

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

createRoot(document.getElementById('root')!).render(celular ? <Celular /> : <App />);
