import { useEffect, useRef, useState } from 'react';
import { DatacenterScene } from './Scene3D';
import { api, useWorld, world, type Ev } from '../world';
import { useShell } from '../desktop/Desktop';

// O mapa 3D com o HUD da fase por cima: objetivos, dicas, cronômetro e o
// feed do que a engine acabou de ver.
export function SceneView({ selected, onSelect }: { selected: string | null; onSelect: (n: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<DatacenterScene | null>(null);
  const snap = useWorld();
  const shell = useShell();
  const [feed, setFeed] = useState<(Ev & { k: number })[]>([]);
  const [hudOpen, setHudOpen] = useState(true);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const s = new DatacenterScene(host.current!);
    scene.current = s;
    const off = world.onEvent((e) => {
      s.onEvent(e);
      if (e.kind !== 'objective') setFeed((f) => [{ ...e, k: e.t + Math.random() }, ...f].slice(0, 5));
    });
    return () => { off(); s.dispose(); };
  }, []);
  useEffect(() => { if (scene.current) scene.current.onSelect = onSelect; }, [onSelect]);
  useEffect(() => { scene.current?.setNodes(snap.nodes); }, [snap.nodes]);
  useEffect(() => { scene.current?.setSelected(selected); }, [selected]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const l = snap.level;
  const secs = l?.startedAt ? Math.max(0, Math.floor((now - l.startedAt) / 1000)) : 0;
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const over = l?.tempoMax ? secs > l.tempoMax : false;

  return (
    <div className="scene3d">
      <div className="scene-host" ref={host} />
      {l && (
        <div className={`hud${hudOpen ? '' : ' closed'}`}>
          <div className="hud-head" onClick={() => setHudOpen((o) => !o)}>
            <span className="hud-ato">Ato {l.ato} · {l.atoTitulo}</span>
            <span className={`hud-time${over && !l.completed ? ' over' : ''}`} title={l.tempoMax ? `⭐ em até ${Math.round(l.tempoMax / 60)} min` : ''}>⏱ {l.completed ? '✓' : mmss}</span>
            <span className="hud-tog">{hudOpen ? '▾' : '▸'}</span>
          </div>
          <div className="hud-title">{l.titulo}</div>
          {hudOpen && (
            <>
              <p className="hud-brief">{l.briefing}</p>
              <ul className="objs">
                {l.objetivos.map((o) => (
                  <li key={o.id} className={o.done ? 'done' : ''}><span className="box">{o.done ? '✓' : ''}</span><span>{o.texto}</span></li>
                ))}
              </ul>
              {l.dicas.map((d, i) => <div key={i} className="hint">💡 <Md text={d} /></div>)}
              <div className="hud-actions">
                <button className="ghost" disabled={l.dicas.length >= l.dicasTotal || l.completed}
                  onClick={() => api.hint().catch(() => {})}>💡 dica ({l.dicas.length}/{l.dicasTotal})</button>
                {l.objetivos.some((o) => o.texto.includes('Navegador')) && <button className="ghost" onClick={() => shell.open('navegador')}>🌐 Navegador</button>}
              </div>
            </>
          )}
        </div>
      )}
      <div className="feed" aria-live="polite">
        {feed.map((e) => <div key={e.k} className={`ev ${e.kind === 'conn' ? (e.ok ? 'ok' : 'err') : e.kind === 'exit' || e.kind === 'unlisten' ? 'err' : e.ok ? 'ok' : 'info'}`}>{e.text}</div>)}
      </div>
      <div className="legend">● processo &nbsp; ◎ porta em LISTEN &nbsp; • conexão TCP &nbsp;·&nbsp; arraste para girar · clique numa máquina</div>
    </div>
  );
}

// `código` em dicas
function Md({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/).map((p, i) => (p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>))}</>;
}
