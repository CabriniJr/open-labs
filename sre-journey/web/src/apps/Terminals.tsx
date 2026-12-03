import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { useWorld } from '../world';

// Uma aba por máquina. Cada aba é um bash de verdade dentro do container,
// ligado por WebSocket à engine.
export function Terminals({ nodes, active, onActive }: { nodes: string[]; active: string | null; onActive: (n: string) => void }) {
  const snap = useWorld();
  return (
    <div className="terms">
      <div className="tabs">
        {nodes.map((n) => {
          const st = snap.nodes.find((x) => x.name === n);
          const busy = st?.procs.some((p) => p.name !== 'bash');
          return (
            <button key={n} className={`tab${n === active ? ' on' : ''}`} onClick={() => onActive(n)}>
              <span className={`dot${st?.up ? (busy ? ' busy' : ' up') : ''}`} />{n}
              <span className="tab-ip">{st?.ip}</span>
            </button>
          );
        })}
        <span className="tab lock" title="chega no Ato 3">🔒 control-plane</span>
      </div>
      <div className="term-stack">
        {nodes.map((n) => <Term key={n} node={n} visible={n === active} />)}
      </div>
    </div>
  );
}

function Term({ node, visible }: { node: string; visible: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ fit: () => void; focus: () => void } | null>(null);

  useEffect(() => {
    const term = new Terminal({
      fontFamily: 'JetBrains Mono, Cascadia Mono, Menlo, Consolas, monospace', fontSize: 13, cursorBlink: true,
      theme: { background: '#070b12', foreground: '#d8e3f0', cursor: '#3ef0c0', selectionBackground: '#2f4a6680',
        green: '#3ef0c0', brightGreen: '#5ff5c8', blue: '#6aa8ff', brightBlue: '#8cbcff' },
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
      ws.onmessage = (m) => term.write(typeof m.data === 'string' ? m.data : new Uint8Array(m.data));
      ws.onclose = () => { if (!closed) term.write('\r\n\x1b[2m[sessão encerrada: Enter para abrir outra]\x1b[0m\r\n'); ws = null; };
    };
    term.onData((d) => {
      if (!ws) { if (d === '\r') connect(); return; }
      if (ws.readyState === WebSocket.OPEN) ws.send(enc.encode(d));
    });
    term.onResize(({ cols, rows }) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cols, rows })); });
    const ro = new ResizeObserver(() => safeFit());
    ro.observe(host.current!);
    api.current = { fit: safeFit, focus: () => term.focus() };
    connect();
    return () => { closed = true; ro.disconnect(); ws?.close(); term.dispose(); };
  }, [node]);

  useEffect(() => { if (visible) { api.current?.fit(); api.current?.focus(); } }, [visible]);

  return <div className="term" style={{ display: visible ? 'block' : 'none' }} ref={host} data-node={node} />;
}
