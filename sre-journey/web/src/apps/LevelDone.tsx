import { useEffect, useState } from 'react';
import { api, useWorld, type LevelInfo } from '../world';
import { proximaFase } from '../game/proxima';
import { useShell } from '../desktop/Desktop';
import { useEco } from '../game/useEco';
import { brl } from '../game/eco';

// Sem autoFocus nos botões: o diálogo abre enquanto o jogador ainda digita no
// terminal, e o Enter seguinte apertaria "Próxima fase" sem ele querer.
export function LevelDone() {
  const l = useWorld().level;
  const shell = useShell();
  const eco = useEco();
  const [prox, setProx] = useState<LevelInfo | null>(null);
  useEffect(() => { if (l?.completed) api.levels().then((lv) => setProx(proximaFase(lv, l.id))).catch(() => {}); }, [l?.id, l?.completed]);
  if (!l) return null;
  const seguir = prox && (
    <button className="xpbtn primary" onClick={() => { shell.close('concluida'); shell.open('faculdade', prox.id); }}>Próxima fase: {prox.titulo} ▶</button>
  );
  const en = eco?.ultima?.fase === l.id ? eco.ultima : undefined;
  // o fim da parte 1 do tutorial (só terminal): o jogador ganha o Workspace
  const presente = l.interface === 'terminal' && !!prox?.tutorial && prox.interface !== 'terminal' && (
    <p className="done-presente">🎁 <b>Você ganhou o Workspace.</b> Daqui pra frente: editor com Go de verdade (cores, erro na hora, completar), o mapa das máquinas e vários terminais lado a lado. O terminal continua lá, só que agora não está sozinho.</p>
  );
  if (l.certificacao) return (
    <div className="done">
      <div className="done-row">
        <div className="done-ico">{l.prova ? '🎓' : l.modo === 'par' ? '🧑‍🏫' : '🧩'}</div>
        <div>
          {l.prova
            ? (l.stars === 3 ? <p><b>Aprovado.</b> Certificação conquistada: o diploma está no app Certificações.</p> : <p><b>Prova concluída fora do tempo.</b> A certificação pede o tempo da prova; dá para refazer.</p>)
            : <p><b>{l.titulo}</b> {l.modo === 'par' ? 'feita.' : 'concluída.'}</p>}
          {!l.prova && l.modo !== 'par' && <div className="done-stars">{'★'.repeat(l.stars)}<span>{'★'.repeat(3 - l.stars)}</span></div>}
          <p>{l.conclusao}</p>
          <p className="dim">Certificação é estudo: não paga e não gasta horas do emprego.</p>
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => { shell.close('concluida'); shell.open('certificacoes'); }}>Certificações</button>
        <button className="xpbtn" onClick={() => shell.close('concluida')}>OK</button>
        {seguir}
      </div>
    </div>
  );
  if (l.modo === 'par' && l.tutorial) return (
    <div className="done">
      <div className="done-row">
        <div className="done-ico">{l.interface === 'terminal' ? '⌨️' : '🧭'}</div>
        <div>
          <p><b>{l.interface === 'terminal' ? 'Feito' : 'Tour feito'}:</b> {l.titulo}.</p>
          <p>{l.conclusao}</p>
          {l.desbloqueia && <p>🔓 Próximo: <i>{l.desbloqueia}</i></p>}
          {presente}
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => shell.close('concluida')}>OK</button>
        {seguir}
      </div>
    </div>
  );
  if (l.modo === 'par') return (
    <div className="done">
      <div className="done-row">
        <div className="done-ico">🤝</div>
        <div>
          <p><b>POC pronta:</b> {l.titulo}.</p>
          <p>{l.conclusao}</p>
          <p className="dim">Foi aula, então sem estrela e sem entrega. O que você montou foi para o 🧰 Kit e volta no próximo desafio.</p>
          {l.desbloqueia && <p>🔓 Próximo: <i>{l.desbloqueia}</i></p>}
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => { shell.close('concluida'); shell.open('kit'); }}>Ver o Kit</button>
        <button className="xpbtn" onClick={() => shell.close('concluida')}>OK</button>
        {seguir}
      </div>
    </div>
  );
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
          {l.id.startsWith('plantao:')
            ? <p className="done-cola">🚨 Plantão conta para o domínio: a habilidade volta para revisão mais tarde, cada vez mais espaçada.</p>
            : <p className="done-cola">📋 A cola desta fase está à venda: <button className="linkbtn" onClick={() => shell.open('colas')}>abrir as Colas</button> (cada estrela vale um ponto de estudo).</p>}
          {l.desbloqueia && <p>🔓 Próxima: <i>{l.desbloqueia}</i></p>}
          {presente}
        </div>
      </div>
      <div className="done-actions">
        <button className="xpbtn" onClick={() => { shell.close('concluida'); shell.open('niveis'); }}>Níveis</button>
        <button className="xpbtn" onClick={() => shell.close('concluida')}>OK</button>
        {seguir}
      </div>
    </div>
  );
}
