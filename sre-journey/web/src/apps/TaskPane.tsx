import { useState } from 'react';
import type { LevelState, NodeState } from '../world';
import { useShell } from '../desktop/Desktop';
import { Progress, TaskGroup, TaskLink } from './xp/widgets';
import { IBulb, IComputer, IFlag, IGlobe, IList, IMap, IRefresh } from './xp/icons';
import { useCareer } from '../game/career';
import { useEco } from '../game/useEco';
import { brl } from '../game/eco';

// O painel azul à esquerda, como o das janelas de pasta: missão, objetivos,
// dicas, as máquinas e as tarefas da fase.
export function TaskPane({ level: l, nodes, selected, onSelect, onHint, onRestart, secs }: {
  level: LevelState; secs: number; nodes: NodeState[]; selected: string | null;
  onSelect: (n: string) => void; onHint: () => void; onRestart: () => void;
}) {
  const shell = useShell();
  const career = useCareer();
  const eco = useEco();
  const done = l.objetivos.filter((o) => o.done).length;
  // as três estrelas, ao vivo: o que ainda dá para ganhar
  const noHints = l.dicas.length === 0;
  const inTime = l.completed ? l.stars - 1 - (noHints ? 1 : 0) > 0 : !l.tempoMax || secs <= l.tempoMax;
  const left = l.tempoMax ? Math.max(0, l.tempoMax - secs) : 0;
  const stars: [boolean, boolean, string, string][] = [
    [l.completed, true, 'Concluir a fase', l.completed ? 'feito' : `${done}/${l.objetivos.length}`],
    [l.completed && noHints, noHints, 'Sem pedir dicas', noHints ? (l.completed ? 'feito' : 'em jogo') : 'perdida'],
    [l.completed && inTime, inTime, `Em até ${Math.round(l.tempoMax / 60)} min`, l.completed ? (inTime ? 'feito' : 'perdida') : inTime ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'perdida'],
  ];
  if (l.modo === 'par') return <PainelPar level={l} nodes={nodes} selected={selected} onSelect={onSelect} onRestart={onRestart} />;
  return (
    <aside className="xp-taskpane">
      <TaskGroup title={`Ato ${l.ato} · ${l.atoTitulo}`} icon={<IFlag s={20} />} special>
        <div className="xp-mission">{l.titulo}</div>
        <p className="xp-brief">{l.briefing}</p>
        <ul className="xp-stars">
          {stars.map(([got, alive, label, st], i) => (
            <li key={i} className={got ? 'got' : alive ? '' : 'lost'}><span className="xp-star">★</span><span>{label}</span><small>{st}</small></li>
          ))}
        </ul>
      </TaskGroup>

      {career && (
        <TaskGroup title="Sua carreira" icon={<span className="xp-badge">★</span>}>
          <div className="xp-rank"><b>{eco?.cargoAtual.nome ?? career.rank}</b><span>{career.stars} de {career.max}★</span></div>
          {eco && <p className={`xp-note${eco.caixa < 0 ? ' xp-neg' : ''}`}>💰 {brl(eco.caixa)} · {eco.cargoAtual.salario ? `${brl(eco.cargoAtual.salario)}/mês` : 'sem salário'}</p>}
          {eco?.proximo
            ? <>
                <Progress value={Math.min(100, (eco.estrelas / Math.max(1, eco.proximo.estrelas)) * 100)} />
                <p className="xp-note">{eco.elegivel ? <>Pronto para a entrevista de <b>{eco.proximo.nome}</b>.</> : eco.estrelas >= eco.proximo.estrelas ? `O RH de ${eco.proximo.nome} liga no dia ${Math.floor(eco.esperaAte ?? 0) + 1}.` : `Faltam ${Math.max(0, eco.proximo.estrelas - eco.estrelas)}★ para a entrevista de ${eco.proximo.nome}.`}</p>
              </>
            : <><Progress value={career.frac * 100} /><p className="xp-note">{career.next ? `Faltam ${career.nextAt - career.stars}★ para ${career.next}.` : 'Topo da carreira. Por enquanto.'}</p></>}
          {eco && <TaskLink icon={<span>💰</span>} onClick={() => shell.open('grana')}>{eco.elegivel ? 'Marcar entrevista' : 'Carreira & Grana'}</TaskLink>}
        </TaskGroup>
      )}

      <TaskGroup title={`Objetivos (${done}/${l.objetivos.length})`} icon={<IList s={18} />}>
        <Progress value={(done / l.objetivos.length) * 100} />
        <ul className="xp-objs">
          {l.objetivos.map((o) => (
            <li key={o.id} className={o.done ? 'done' : ''}>
              <span className="xp-check" aria-checked={o.done} role="checkbox" />
              <span>{o.texto}</span>
            </li>
          ))}
        </ul>
      </TaskGroup>

      {l.prova ? (
        <TaskGroup title="Prova" icon={<IBulb s={18} />} defaultOpen>
          <p className="xp-note">🎓 É prova: sem dica, sem cola e com o Livro fechado. Passa quem termina dentro de {Math.round(l.tempoMax / 60)} min.</p>
        </TaskGroup>
      ) : (
      <TaskGroup title="Dicas" icon={<IBulb s={18} />} defaultOpen={l.dicas.length > 0}>
        {l.dicas.map((d, i) => <p key={i} className="xp-hint"><Md text={d} /></p>)}
        <TaskLink icon={<IBulb />} onClick={onHint} disabled={l.completed || l.dicas.length >= l.dicasTotal}>
          {l.dicas.length >= l.dicasTotal ? 'Sem mais dicas' : `Pedir uma dica (${l.dicas.length}/${l.dicasTotal})`}
        </TaskLink>
        <p className="xp-note">Cada dica custa a estrela "sem dicas".</p>
      </TaskGroup>
      )}

      <TaskGroup title="Máquinas" icon={<IComputer s={18} />}>
        {nodes.map((n) => {
          const frac = n.memMaxMB ? (n.memMB / n.memMaxMB) * 100 : 0;
          const procs = [...new Set(n.procs.map((p) => p.name))];
          return (
            <button key={n.name} className={`xp-node${n.name === selected ? ' sel' : ''}`} onClick={() => onSelect(n.name)}>
              <div className="xp-node-h"><IComputer /><b>{n.name}</b><span>{n.ip}</span></div>
              <Progress value={frac} warn={frac > 80} />
              <div className="xp-node-m">RAM {n.memMB} de {n.memMaxMB} MB</div>
              <div className="xp-node-m">{procs.length ? procs.join(', ') : 'nenhum processo seu'}</div>
              {n.listen.length > 0 && <div className="xp-node-m">portas: {n.listen.map((p) => `:${p}`).join(' ')}</div>}
            </button>
          );
        })}
      </TaskGroup>

      <TaskGroup title="Tarefas da fase" icon={<IMap s={18} />}>
        <TaskLink icon={<IGlobe />} onClick={() => shell.open('navegador')}>Abrir o Navegador</TaskLink>
        <TaskLink icon={<IRefresh />} onClick={onRestart}>Reiniciar a fase</TaskLink>
        <TaskLink icon={<IMap />} onClick={() => shell.open('niveis')}>Voltar aos Níveis</TaskLink>
      </TaskGroup>
    </aside>
  );
}

/** A POC em par: um passo por vez, com o que o Marcão pediu. Os seguintes
 *  ficam escondidos (é pareando, não lista de tarefas); sem relógio nem estrela. */
function PainelPar({ level: l, nodes, selected, onSelect, onRestart }: {
  level: LevelState; nodes: NodeState[]; selected: string | null; onSelect: (n: string) => void; onRestart: () => void;
}) {
  const shell = useShell();
  const [verDica, setVerDica] = useState<string | null>(null);
  const feitos = l.objetivos.filter((o) => o.done);
  const atual = l.objetivos.find((o) => !o.done);
  const prod = l.nos.some((n) => n.tipo === 'prod');
  const faltam = l.objetivos.length - feitos.length - (atual ? 1 : 0);
  return (
    <aside className="xp-taskpane">
      <TaskGroup title={l.certificacao || prod ? '🧑‍🏫 Aula em par com o Marcão' : l.tutorial ? '🧭 Tour em par com o Marcão' : '🤝 POC em par com o Marcão'} icon={<IFlag s={20} />} special>
        <div className="xp-mission">{l.titulo}</div>
        <p className="xp-brief">{l.briefing}</p>
        <p className="xp-note">{prod ? 'Sem relógio: é aula no prod da Nuvenzinha, e o que você fizer nele continua lá na próxima fase.' : l.certificacao ? 'Sem relógio: é a aula da certificação. Anote no caderno, porque a prova não tem dica.' : l.tutorial ? 'Sem relógio: um passo pequeno de cada vez. Fez, viu o resultado, vai pro próximo.' : 'Sem relógio, sem estrela: é aula com as máquinas ligadas e internet de verdade. No fim, a POC vai para o seu kit.'}</p>
      </TaskGroup>
      <TaskGroup title={`Passos (${feitos.length}/${l.objetivos.length})`} icon={<IList s={18} />}>
        <Progress value={(feitos.length / l.objetivos.length) * 100} />
        <ul className="xp-objs">
          {feitos.map((o) => <li key={o.id} className="done"><span className="xp-check" aria-checked role="checkbox" /><span>{o.texto}</span></li>)}
        </ul>
        {atual ? (
          <div className="xp-passo">
            <b>{atual.texto}</b>
            {atual.fala && <p>🧔 <Md text={atual.fala} /></p>}
            {atual.dica && (verDica === atual.id
              ? <p className="xp-hint"><Md text={atual.dica} /></p>
              : <TaskLink icon={<IBulb />} onClick={() => setVerDica(atual.id)}>Travei: me dá uma dica</TaskLink>)}
          </div>
        ) : <p className="xp-note">{l.certificacao ? 'Aula feita. 🎉' : l.tutorial ? 'Tour feito. 🎉' : 'POC pronta. 🎉'}</p>}
        {faltam > 0 && <p className="xp-note">mais {faltam} passo{faltam > 1 ? 's' : ''} depois deste</p>}
      </TaskGroup>
      <TaskGroup title="Máquinas" icon={<IComputer s={18} />}>
        {nodes.map((n) => (
          <button key={n.name} className={`xp-node${n.name === selected ? ' sel' : ''}`} onClick={() => onSelect(n.name)}>
            <div className="xp-node-h"><IComputer /><b>{n.name}</b><span>{n.ip}</span></div>
            <Progress value={n.memMaxMB ? (n.memMB / n.memMaxMB) * 100 : 0} />
            <div className="xp-node-m">RAM {n.memMB} de {n.memMaxMB} MB</div>
          </button>
        ))}
      </TaskGroup>
      <TaskGroup title="Tarefas" icon={<IMap s={18} />}>
        <TaskLink icon={<IGlobe />} onClick={() => shell.open('navegador')}>Abrir o Navegador</TaskLink>
        <TaskLink icon={<IRefresh />} onClick={onRestart}>{l.certificacao ? 'Recomeçar a aula' : l.tutorial ? 'Recomeçar o tour' : 'Recomeçar a POC'}</TaskLink>
      </TaskGroup>
    </aside>
  );
}

function Md({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>))}</>;
}
