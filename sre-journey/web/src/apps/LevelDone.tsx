import { useWorld } from '../world';
import { useShell } from '../desktop/Desktop';
import { useEco } from '../game/useEco';
import { brl } from '../game/eco';

export function LevelDone() {
  const l = useWorld().level;
  const shell = useShell();
  const eco = useEco();
  if (!l) return null;
  const en = eco?.ultima?.fase === l.id ? eco.ultima : undefined;
  return (
    <div className="done">
      <div className="done-row">
        <div className="done-ico">🏆</div>
        <div>
          <div className="done-stars">{'★'.repeat(l.stars)}<span>{'★'.repeat(3 - l.stars)}</span></div>
          <p><b>{l.titulo}</b> concluída.</p>
          <p>{l.conclusao}</p>
          <p className="dim">★ concluir · ★ sem dicas · ★ em até {Math.round(l.tempoMax / 60)} min</p>
          {en && (
            <div className="done-pago">
              <div className="done-valor">💰 {en.valor > 0 ? `+${brl(en.valor)}` : 'R$ 0'}</div>
              <small>
                entrega {brl(en.base)} × qualidade {Math.round(en.qualidade * 100)}% × prazo {Math.round(en.prazo * 100)}%
                {' '}({en.dias.toFixed(1)} de {en.prazoDias} dias{en.prazo > 1 ? ', bônus por adiantar' : en.prazo < 1 ? ', atrasou' : ''})
                {en.jaPago > 0 && <> · já tinha recebido {brl(en.jaPago)}: {en.valor > 0 ? 'paga só a diferença' : 'o cliente não paga duas vezes'}</>}
              </small>
              {en.prod && <p className="done-prod">🚀 <b>{en.prod}</b> entrou em prod. <button className="linkbtn" onClick={() => { shell.close('concluida'); shell.open('nuvem'); }}>Abrir a Nuvenzinha</button> e ligue máquinas para ele rodar (e dar dinheiro).</p>}
            </div>
          )}
          <p className="done-cola">📋 A cola desta fase está à venda: <button className="linkbtn" onClick={() => shell.open('colas')}>abrir as Colas</button> (cada estrela vale um ponto de estudo).</p>
          {l.desbloqueia && <p>🔓 Próxima: <i>{l.desbloqueia}</i></p>}
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => { shell.close('concluida'); shell.open('niveis'); }}>Níveis</button>
        <button className="xpbtn" autoFocus onClick={() => shell.close('concluida')}>OK</button>
      </div>
    </div>
  );
}
