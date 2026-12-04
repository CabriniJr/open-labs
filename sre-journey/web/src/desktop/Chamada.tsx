// A chamada do Marcão chegando: ele liga logo que o computador termina de
// ligar. Atender põe ele na janelinha de vídeo; recusar, ele liga de novo
// daqui a pouco, cada vez com menos paciência. Na terceira, desiste e manda
// recado (e fica o botão de ligar para ele na bandeja).
import { useEffect } from 'react';
import { PixelMarcao } from '../buddy/pixel';
import { toqueDeChamada } from '../som/som';
import { buddy } from '../buddy/store';

const TEXTOS = [
  'Marcão está te ligando…',
  'Marcão de novo. "Eu tô vendo que você tá online."',
  'Marcão, pela terceira vez. Atende logo.',
];

export function Chamada({ tentativa, onAtender, onRecusar }: { tentativa: number; onAtender: () => void; onRecusar: () => void }) {
  useEffect(() => toqueDeChamada(), []);
  return (
    <div className="ch-toast" role="dialog" aria-label="chamada de vídeo">
      <div className="ch-topo">📹 Chamada de vídeo</div>
      <div className="ch-corpo">
        <div className="ch-avatar"><PixelMarcao mood="wave" talking={false} outfit={buddy.s.outfit} scale={1.2} still /></div>
        <div>
          <b>Marcão</b> <small>dev sênior</small>
          <p>{TEXTOS[Math.min(tentativa, TEXTOS.length - 1)]}</p>
        </div>
      </div>
      <div className="ch-botoes">
        <button className="ch-atender" onClick={onAtender} autoFocus>📞 Atender</button>
        <button className="ch-recusar" onClick={onRecusar}>Recusar</button>
      </div>
    </div>
  );
}
