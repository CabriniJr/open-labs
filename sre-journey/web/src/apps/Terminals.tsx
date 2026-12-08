import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Foguinho } from './Foguinho';
import '@xterm/xterm/css/xterm.css';
import { useWorld } from '../world';
import { tecla } from '../som/som';
import type { LoggedEv } from './Workspace';
import { ICheck, IError, IInfo, IList, ILock, ITerminal } from './xp/icons';

// Uma aba por máquina (cada uma, um bash de verdade dentro do container) e a
// aba Eventos: o que a engine viu acontecer, em lista detalhada.
export function Terminals({ nodes, trancadas = [], tab, onTab, events }: { nodes: string[];
  /** máquinas sem aba ainda: a primeira entrada é por `ssh` de dentro de outra */ trancadas?: string[];
  tab: string | null; onTab: (t: string) => void; events: LoggedEv[] }) {
  const snap = useWorld();
  // aba de uma máquina que não existe mais (fase anterior): volta para a primeira
  const cur = tab && (tab === 'eventos' || nodes.includes(tab)) ? tab : nodes[0];
  // snippet do Livro para a máquina dele: troca para a aba certa antes de colar
  useEffect(() => {
    const f = (e: Event) => { const no = (e as CustomEvent<{ no?: string }>).detail.no; if (no && nodes.includes(no) && no !== cur) onTab(no); };
    window.addEventListener('sj-digitar', f);
    return () => window.removeEventListener('sj-digitar', f);
  }, [nodes, cur, onTab]);
  return (
    <div className="xp-tabctl">
      <div className="xp-tabs" role="tablist">
        {nodes.map((n) => {
          const st = snap.nodes.find((x) => x.name === n);
          const busy = st?.procs.some((p) => p.name !== 'bash');
          return (
            <button key={n} role="tab" aria-selected={n === cur} className={`xp-tab${n === cur ? ' on' : ''}`} onClick={() => onTab(n)}>
              <ITerminal s={14} />{n}<span className={`xp-led${st?.up ? (busy ? ' busy' : ' up') : ''}`} />
            </button>
          );
        })}
        {trancadas.map((n) => (
          <span key={n} className="xp-tab lock ssh" title={`Ainda sem aba: entre de dentro de outra máquina com  ssh ${n}  (a aba abre na primeira vez)`}>
            <ILock s={14} />{n}<code>ssh {n}</code>
          </span>
        ))}
        <button role="tab" aria-selected={cur === 'eventos'} className={`xp-tab${cur === 'eventos' ? ' on' : ''}`} onClick={() => onTab('eventos')}>
          <IList s={14} />Eventos{events.length > 0 && <span className="xp-count">{events.length}</span>}
        </button>
        <span className="xp-tab lock" title="chega no Ato 2, quando você instalar o Kubernetes"><ILock s={14} />control-plane</span>
      </div>
      <div className="xp-tabpage">
        {nodes.map((n) => <Term key={n} node={n} visible={n === cur} />)}
        {cur !== 'eventos' && <Foguinho />}
        {cur === 'eventos' && <Events events={events} />}
      </div>
    </div>
  );
}

function Events({ events }: { events: LoggedEv[] }) {
  return (
    <div className="xp-list">
      <table>
        <thead><tr><th style={{ width: 70 }}>Hora</th><th style={{ width: 90 }}>Máquina</th><th style={{ width: 90 }}>Tipo</th><th>Descrição</th></tr></thead>
        <tbody>
          {events.map((e) => {
            const bad = (e.kind === 'conn' && !e.ok) || e.kind === 'exit' || e.kind === 'unlisten';
            return (
              <tr key={e.id}>
                <td>{new Date(e.t).toLocaleTimeString('pt-BR')}</td>
                <td>{e.node ?? '—'}</td>
                <td><span className="xp-evtype">{bad ? <IError s={14} /> : e.ok ? <ICheck s={14} /> : <IInfo s={14} />}{KIND[e.kind] ?? e.kind}</span></td>
                <td>{e.text}</td>
              </tr>
            );
          })}
          {!events.length && <tr><td colSpan={4} className="xp-dim">Nada ainda. Rode algo num terminal.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

const KIND: Record<string, string> = { ssh: 'ssh', conn: 'conexão', listen: 'porta', unlisten: 'porta', proc: 'processo', exit: 'processo', objective: 'objetivo', level: 'fase', info: 'editor' };

// Fósforo verde: tudo é tom de verde, como num monitor monocromático (as cores
// do bash viram brilho, não matiz).
const VERDE = { background: '#00000000', foreground: '#5dff8b', cursor: '#7dffa4', cursorAccent: '#031a08', selectionBackground: '#5dff8b55',
  black: '#0b3d18', red: '#9dffb8', green: '#5dff8b', yellow: '#b8ffcc', blue: '#3fd46c', magenta: '#8affaa', cyan: '#7dffa4', white: '#5dff8b',
  brightBlack: '#2f8f4c', brightRed: '#c8ffd8', brightGreen: '#a8ffc0', brightYellow: '#e0ffe8', brightBlue: '#6cff98', brightMagenta: '#b0ffc6', brightCyan: '#a8ffc0', brightWhite: '#d8ffe4' };

/** Um bash de verdade numa máquina. `retro`: o monitor de fósforo da parte 1 do tutorial. */
export function Term({ node, visible, retro = false, fonte, filtro }: { node: string; visible: boolean; retro?: boolean;
  /** tamanho da letra (o celular usa outro) */ fonte?: number;
  /** o teclado do celular: Ctrl/Alt presos mudam o que o teclado do sistema digita */ filtro?: (d: string) => string }) {
  const filtroRef = useRef(filtro);
  filtroRef.current = filtro;
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ fit: () => void; focus: () => void } | null>(null);

  useEffect(() => {
    const term = retro ? new Terminal({
      fontFamily: '"DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace', fontSize: fonte ?? 17, fontWeight: '500', lineHeight: 1.12,
      cursorBlink: true, cursorStyle: 'block', allowTransparency: true, theme: VERDE, scrollback: 5000, allowProposedApi: false,
    }) : new Terminal({
      // console clássico: fundo preto, texto cinza, cursor em bloco
      fontFamily: '"Lucida Console", Consolas, "Courier New", monospace', fontSize: fonte ?? 13, cursorBlink: true, cursorStyle: 'block',
      theme: { background: '#000000', foreground: '#c0c0c0', cursor: '#c0c0c0', cursorAccent: '#000000', selectionBackground: '#c0c0c066',
        green: '#3fcf3f', brightGreen: '#5fff5f', blue: '#3b78ff', brightBlue: '#6fa0ff' },
      scrollback: 5000, allowProposedApi: false,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current!);
    let ws: WebSocket | null = null;
    let closed = false;
    const enc = new TextEncoder();
    const safeFit = () => { try { if (host.current && host.current.offsetWidth > 0) fit.fit(); } catch { /* ainda sem tamanho */ } };

    const connect = () => {
      safeFit();
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/ws/term?node=${encodeURIComponent(node)}&cols=${term.cols}&rows=${term.rows}`);
      ws.binaryType = 'arraybuffer';
      const dec = new TextDecoder();
      ws.onmessage = (m) => {
        const dado = typeof m.data === 'string' ? m.data : new Uint8Array(m.data);
        term.write(dado);
        // o Marcão lê o que você leu: os erros de verdade aparecem na saída
        const texto = typeof dado === 'string' ? dado : dec.decode(dado, { stream: true });
        window.dispatchEvent(new CustomEvent('sj-saida', { detail: { node, texto } }));
      };
      ws.onclose = () => { if (!closed) term.write('\r\n\x1b[2m[sessão encerrada: Enter para abrir outra]\x1b[0m\r\n'); ws = null; };
    };
    // no celular quem estala é o filtro (o teclado do Android nem sempre manda tecla)
    if (retro && !filtroRef.current) term.onKey(({ domEvent }) => tecla(domEvent.key === 'Enter'));
    term.onData((d0) => {
      const d = filtroRef.current ? filtroRef.current(d0) : d0;
      if (!ws) { if (d === '\r') connect(); return; }
      if (ws.readyState === WebSocket.OPEN) ws.send(enc.encode(d));
    });
    term.onResize(({ cols, rows }) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cols, rows })); });
    const ro = new ResizeObserver(() => safeFit());
    ro.observe(host.current!);
    api.current = { fit: safeFit, focus: () => term.focus() };
    // o Livro cola o comando (sem Enter: quem roda é você)
    const colar = (e: Event) => {
      const { cmd, no } = (e as CustomEvent<{ cmd: string; no?: string }>).detail;
      // máquina sem aba (ainda não entrou por ssh): cola onde você está
      const temAba = no && document.querySelector(`.xp-term[data-node="${CSS.escape(no)}"]`);
      const meu = temAba ? no === node : host.current?.style.display !== 'none';
      if (!meu) return;
      setTimeout(() => { term.paste(cmd); term.focus(); }, 60);
    };
    window.addEventListener('sj-digitar', colar);
    // o teclado do celular manda teclas prontas (Esc, Tab, setas, Ctrl+C)
    const teclaCel = (e: Event) => {
      const { data, no } = (e as CustomEvent<{ data: string; no?: string }>).detail;
      if (no && no !== node) return;
      if (!ws) { if (data === '\r') connect(); return; }
      if (ws.readyState === WebSocket.OPEN) ws.send(enc.encode(data));
    };
    window.addEventListener('sj-tecla', teclaCel);
    connect();
    return () => { closed = true; window.removeEventListener('sj-digitar', colar); window.removeEventListener('sj-tecla', teclaCel); ro.disconnect(); ws?.close(); term.dispose(); };
  }, [node, retro]);

  useEffect(() => { if (visible) { api.current?.fit(); api.current?.focus(); } }, [visible]);

  return <div className="xp-term" style={{ display: visible ? 'block' : 'none' }} ref={host} data-node={node} />;
}
