// O Livro como livro: capa de couro aberta por cima da tela, com a fita
// vermelha para fechar. Usado na parte 1 do tutorial, que é só terminal.
import { useEffect, type ReactNode } from 'react';
import { cliqueRetro } from '../som/som';
import './retro.css';

export function LivroAberto({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className="livro-aberto" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="la-livro" role="dialog" aria-label="Livro">
        <button className="la-fita" title="Fechar o livro (Esc)" onClick={() => { cliqueRetro(); onClose(); }}>✕</button>
        <div className="la-papel">{children}</div>
      </div>
    </div>
  );
}
