import { useEffect, useRef, useState } from 'react';
import { Viewport3D } from '../cena/Viewport3D';
import { LENTES, type Lente } from '../cena/modelo';
import { lente, useLente } from '../cena/lente';
import { useWorld, world } from '../world';

const LEGENDA: Record<Lente, string> = {
  fisico: 'rack com servidores   ·   switch no topo   ·   ● processo (LED)   ▭ porta em LISTEN (RJ45)   • conexão TCP',
  rede: 'L2 a bridge   ·   L3 um IP por máquina   ·   L4 as portas e quem ouve nelas   ·   • conexão TCP',
  k8s: 'Node = máquina   ·   Pod = programa rodando   ·   ◯ containerPort   ·   - - - control plane (Ato 3)',
};

// preferências do viewport, guardadas entre sessões
type Prefs = { pixel: boolean; plano: boolean };
const lerPrefs = (): Prefs => {
  try { return { pixel: true, plano: false, ...JSON.parse(localStorage.getItem('sj-vp') ?? '{}') }; } catch { return { pixel: true, plano: false }; }
};

// O viewport: moderno por dentro, sem nada por cima além da barra de lentes.
// Objetivos e eventos ficam no painel de tarefas e na aba Eventos.
export function SceneView({ selected, onSelect }: { selected: string | null; onSelect: (n: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const vp = useRef<Viewport3D | null>(null);
  const snap = useWorld();
  const l = useLente();
  const fase = snap.level?.id;
  const [prefs, setPrefs] = useState(lerPrefs);
  const mudar = (p: Partial<Prefs>) => setPrefs((x) => { const n = { ...x, ...p }; localStorage.setItem('sj-vp', JSON.stringify(n)); return n; });

  useEffect(() => {
    const s = new Viewport3D(host.current!);
    vp.current = s;
    s.setLente(lente.get());
    const off = world.onEvent((e) => s.onEvent(e));
    return () => { off(); s.dispose(); };
  }, []);
  // cada fase abre na lente que ensina melhor (viewport: no YAML)
  useEffect(() => {
    const v = snap.level?.viewport;
    if (fase) lente.set(LENTES.some((x) => x.id === v) ? (v as Lente) : 'fisico');
  }, [fase]);
  useEffect(() => { vp.current?.setPixel(prefs.pixel); }, [prefs.pixel]);
  useEffect(() => { vp.current?.setPlano(prefs.plano); }, [prefs.plano]);
  useEffect(() => { vp.current?.setLente(l); }, [l]);
  useEffect(() => { if (vp.current) vp.current.onSelect = onSelect; }, [onSelect]);
  useEffect(() => { vp.current?.setNodes(snap.nodes, snap.gateway); }, [snap.nodes, snap.gateway]);
  useEffect(() => { vp.current?.setSelected(selected); }, [selected]);

  const onKey = (e: React.KeyboardEvent) => {
    const x = LENTES.find((y) => y.tecla === e.key);
    if (x) lente.set(x.id);
    else if (e.key === 'p') mudar({ pixel: !prefs.pixel });
    else if (e.key === 'v') mudar({ plano: !prefs.plano });
  };

  return (
    <div className="scene3d" tabIndex={0} onKeyDown={onKey}>
      <div className="scene-host" ref={host} />
      <div className="vp-lentes" role="tablist" aria-label="Lente do viewport">
        {LENTES.map((x) => (
          <button key={x.id} role="tab" aria-selected={l === x.id} className={l === x.id ? 'on' : ''} title={`Lente ${x.nome} (tecla ${x.tecla})`}
            onClick={() => lente.set(x.id)}>
            <u>{x.tecla}</u> {x.nome}
          </button>
        ))}
      </div>
      <div className="vp-lentes vp-opcoes" aria-label="Vista">
        <button className={prefs.plano ? 'on' : ''} aria-pressed={prefs.plano} title="Vista chapada, de frente (tecla V)" onClick={() => mudar({ plano: !prefs.plano })}>2D</button>
        <button className={prefs.pixel ? 'on' : ''} aria-pressed={prefs.pixel} title="Pixelado (tecla P)" onClick={() => mudar({ pixel: !prefs.pixel })}>Pixel</button>
      </div>
      <div className="vp-legend">{LEGENDA[l]}</div>
    </div>
  );
}
