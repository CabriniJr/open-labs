// O HUD do viewport: a camada de "filme" por cima do 3D. Não desenha nada
// que o 3D já mostra; diz o que está acontecendo AGORA (status ao vivo,
// telemetria, o feed do que a engine viu) e conta tudo da máquina sob o mouse.
// É a organização que a gente tem na cabeça quando navega num sistema: onde
// estou, o que tem aqui, o que mudou. Leve: um relógio por segundo, o feed só
// muda quando chega evento.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { world, type Ev, type NodeState } from '../world';
import { LENTES, cenaDe, type Lente } from './modelo';
import './hud.css';

const SUB: Record<Lente, string> = {
  fisico: 'o ferro · rack, servidor, cabo',
  rede: 'as camadas · L2 enlace · L3 IP · L4 portas',
  docker: 'o container por trás de cada servidor',
  k8s: 'o mundo como o kubectl enxerga',
};

type Linha = { id: number; hora: string; tag: string; cls: string; no?: string; texto: string };
const TAG: Record<string, [string, string]> = {
  cmd: ['CMD', 'cmd'], listen: ['LISTEN', 'ok'], proc: ['PROC', 'proc'], objective: ['OBJETIVO', 'obj'],
  tempo: ['TEMPO', 'tempo'], grana: ['GRANA', 'tempo'],
};
const hora = (d = new Date()) => d.toLocaleTimeString('pt-BR', { hour12: false });
const BALDES = 20, PASSO = 3000; // 20 baldes de 3 s: o último minuto

export const ATALHOS: [string, string][] = [
  ['1 2 3 4', 'trocar de lente: Físico, Rede, Docker, Kubernetes'],
  ['Tab / Shift+Tab', 'próxima / anterior máquina'],
  ['duplo clique', 'chegar perto da máquina'],
  ['Esc', 'voltar a câmera para a lente'],
  ['C', 'centralizar a câmera'],
  ['V', 'vista 2D (de frente)'],
  ['H', 'mostrar / esconder o HUD'],
  ['L', 'rótulos'], ['R', 'girar'], ['P', 'retrô'], ['B', 'brilho'],
  ['?', 'esta ajuda'],
];

export function Hud({ lente, nodes, hover, selecionado, ajuda, onAjuda, trilha }: {
  lente: Lente; nodes: NodeState[]; hover: string | null; selecionado: string | null; ajuda: boolean; onAjuda: (on: boolean) => void;
  /** a trilha do cluster ocupa o topo: o HUD desce */
  trilha: boolean;
}) {
  const [agora, setAgora] = useState(() => hora());
  const [feed, setFeed] = useState<Linha[]>([]);
  const [conns, setConns] = useState<number[]>(() => Array(BALDES).fill(0));
  const balde = useRef(0);
  const seq = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setAgora(hora()), 1000);
    const c = setInterval(() => { const n = balde.current; balde.current = 0; setConns((x) => [...x.slice(1), n]); }, PASSO);
    const off = world.onEvent((e: Ev) => {
      if (e.kind === 'conn') balde.current++;
      const [tag, cls] = e.kind === 'conn' ? (e.ok ? ['CONN', 'ok'] : ['RECUSADA', 'erro']) : TAG[e.kind] ?? [e.kind.toUpperCase(), 'cmd'];
      const texto = e.kind === 'conn' ? `${e.from ?? '?'} → ${e.node ?? '?'}:${e.port ?? ''}` : e.text;
      setFeed((f) => [{ id: ++seq.current, hora: hora(), tag, cls, no: e.kind === 'conn' ? undefined : e.node, texto }, ...f].slice(0, 5));
    });
    return () => { clearInterval(t); clearInterval(c); off(); };
  }, []);

  const g = useMemo(() => cenaDe(nodes), [nodes]);
  const procs = g.hosts.reduce((a, h) => a + h.procs.length, 0);
  const portas = g.hosts.reduce((a, h) => a + h.portas.length, 0);
  const porMin = conns.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...conns);
  const linha = conns.map((v, i) => `${(i / (BALDES - 1)) * 100},${22 - (v / max) * 20}`).join(' ');
  const foco = hover ?? selecionado;
  const h = g.hosts.find((x) => x.id === foco);
  const nome = LENTES.find((x) => x.id === lente)?.nome ?? lente;

  return (
    <div className={`hud${trilha ? ' com-trilha' : ''}`}>
      <i className="hud-canto tl" aria-hidden="true" /><i className="hud-canto tr" aria-hidden="true" /><i className="hud-canto bl" aria-hidden="true" /><i className="hud-canto br" aria-hidden="true" />

      {/* a troca de lente passa como um scan, com o nome grande */}
      <div key={lente} className="hud-scan" aria-hidden="true"><b>{nome}</b><small>{SUB[lente]}</small></div>

      <div className="hud-status">
        <span className="vivo">● AO VIVO</span>
        <span>LENTE <b>{nome}</b></span>
        <span><b>{g.hosts.length}</b> {g.hosts.length === 1 ? 'máquina' : 'máquinas'}</span>
        <span><b>{procs}</b> proc</span>
        <span><b>{portas}</b> {portas === 1 ? 'porta' : 'portas'}</span>
        <span><b>{porMin}</b> conn/min</span>
        <span className="relogio">{agora}</span>
      </div>

      <div className="hud-tele">
        <div className="hud-tit">TELEMETRIA</div>
        {g.hosts.map((x) => {
          const f = x.memMaxMB ? Math.min(1, x.memMB / x.memMaxMB) : 0;
          return (
            <div key={x.id} className={`tl-no${x.id === selecionado ? ' sel' : ''}${x.up ? '' : ' fora'}`}>
              <span className="nm">{x.id}</span>
              <span className={`barra${f > 0.8 ? ' quente' : ''}`}><i style={{ width: `${Math.max(2, f * 100)}%` }} /></span>
              <span className="v">{x.memMB}<small>/{x.memMaxMB}M</small></span>
            </div>
          );
        })}
        <div className="hud-tit">TCP · último minuto</div>
        <svg className="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={`0,24 ${linha} 100,24`} className="area" />
          <polyline points={linha} className="traco" />
        </svg>
      </div>

      {feed.length > 0 && (
        <ol className="hud-feed">
          {feed.map((l) => (
            <li key={l.id}><time>{l.hora}</time><span className={`tag ${l.cls}`}>{l.tag}</span>{l.no && <em>{l.no}</em>}<span className="tx">{l.texto}</span></li>
          ))}
        </ol>
      )}

      {h && foco === selecionado && !hover ? (
        // só a máquina ativa, sem mouse em cima: uma linha, para não tapar a cena
        <div className="hud-alvo"><span className="mira">◢</span> ALVO <b>{h.id}</b> <span>{h.ip}</span>
          <span><b>{h.procs.length}</b> proc</span><span><b>{h.portas.length}</b> {h.portas.length === 1 ? 'porta' : 'portas'}</span>
          <span className={`est ${h.up ? 'up' : 'down'}`}>{h.up ? 'UP' : 'DOWN'}</span></div>
      ) : h && (
        <section className={`hud-insp${h.id === selecionado ? ' fixo' : ''}`}>
          <header><span className="mira">◢</span> ALVO <b>{h.id}</b><span className={`est ${h.up ? 'up' : 'down'}`}>{h.up ? 'UP' : 'DOWN'}</span></header>
          <dl>
            <dt>container</dt><dd>{h.container}</dd>
            {h.imagem && <><dt>imagem</dt><dd>{h.imagem}</dd></>}
            <dt>ip</dt><dd><b>{h.ip}</b>/24 · {h.rede}</dd>
            {h.cpus > 0 && <><dt>cpu</dt><dd>{h.cpus} núcleo{h.cpus === 1 ? '' : 's'}</dd></>}
            <dt>ram</dt><dd><span className="barra"><i style={{ width: `${Math.max(2, (h.memMaxMB ? h.memMB / h.memMaxMB : 0) * 100)}%` }} /></span> {h.memMB}/{h.memMaxMB} MB</dd>
          </dl>
          <div className="hud-tit">PROCESSOS · {h.procs.length}</div>
          <ul className="lista">
            {h.procs.slice(0, 6).map((p) => <li key={p.pid}><code>{p.pid}</code>{p.name}</li>)}
            {h.procs.length > 6 && <li className="mais">+{h.procs.length - 6}</li>}
            {!h.procs.length && <li className="mais">nenhum</li>}
          </ul>
          <div className="hud-tit">PORTAS · {h.portas.length}</div>
          <ul className="lista">
            {h.portas.map((p) => <li key={p.id}><code>:{p.port}</code>{p.proc ? `← ${p.proc}` : 'ouvindo'}</li>)}
            {!h.portas.length && <li className="mais">nada em LISTEN: ninguém atende</li>}
          </ul>
          <footer>{h.id === selecionado ? 'duplo clique: chegar perto · Tab: próxima · Esc: voltar' : 'clique: escolher · duplo clique: chegar perto'}</footer>
        </section>
      )}

      {ajuda && (
        <div className="hud-ajuda" role="dialog" aria-label="Atalhos do viewport" onClick={() => onAjuda(false)}>
          <div className="hud-tit">ATALHOS DO VIEWPORT</div>
          <dl>{ATALHOS.map(([k, v]) => <Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></Fragment>)}</dl>
          <small>clique ou Esc para fechar</small>
        </div>
      )}
    </div>
  );
}
