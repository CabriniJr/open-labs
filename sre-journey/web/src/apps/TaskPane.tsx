import type { LevelState, NodeState } from '../world';
import { useShell } from '../desktop/Desktop';
import { Progress, TaskGroup, TaskLink } from './xp/widgets';
import { IBulb, IComputer, IFlag, IGlobe, IList, IMap, IRefresh } from './xp/icons';

// O painel azul à esquerda, como o das janelas de pasta: missão, objetivos,
// dicas, as máquinas e as tarefas da fase.
export function TaskPane({ level: l, nodes, selected, onSelect, onHint, onRestart }: {
  level: LevelState; nodes: NodeState[]; selected: string | null;
  onSelect: (n: string) => void; onHint: () => void; onRestart: () => void;
}) {
  const shell = useShell();
  return (
    <aside className="xp-taskpane">
      <TaskGroup title={`Ato ${l.ato} · ${l.atoTitulo}`} icon={<IFlag s={20} />} special>
        <div className="xp-mission">{l.titulo}</div>
        <p className="xp-brief">{l.briefing}</p>
      </TaskGroup>

      <TaskGroup title="Objetivos" icon={<IList s={18} />}>
        <ul className="xp-objs">
          {l.objetivos.map((o) => (
            <li key={o.id} className={o.done ? 'done' : ''}>
              <span className="xp-check" aria-checked={o.done} role="checkbox" />
              <span>{o.texto}</span>
            </li>
          ))}
        </ul>
      </TaskGroup>

      <TaskGroup title="Dicas" icon={<IBulb s={18} />} defaultOpen={l.dicas.length > 0}>
        {l.dicas.map((d, i) => <p key={i} className="xp-hint"><Md text={d} /></p>)}
        <TaskLink icon={<IBulb />} onClick={onHint} disabled={l.completed || l.dicas.length >= l.dicasTotal}>
          {l.dicas.length >= l.dicasTotal ? 'Sem mais dicas' : `Pedir uma dica (${l.dicas.length}/${l.dicasTotal})`}
        </TaskLink>
        <p className="xp-note">Cada dica custa a estrela "sem dicas".</p>
      </TaskGroup>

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

function Md({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>))}</>;
}
