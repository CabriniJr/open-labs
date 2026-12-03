import { useEffect, useRef } from 'react';
import { Viewport3D } from '../cena/Viewport3D';
import { LENTES, type Lente } from '../cena/modelo';
import { lente, useLente } from '../cena/lente';
import { useWorld, world } from '../world';

const LEGENDA: Record<Lente, string> = {
  fisico: '● processo (LED)   ▭ porta em LISTEN (patch panel)   • conexão TCP   ·   arraste para girar, clique numa máquina',
  rede: 'L2 a bridge   ·   L3 um IP por máquina   ·   L4 as portas e quem ouve nelas   ·   • conexão TCP',
};

// O viewport: moderno por dentro, sem nada por cima além da barra de lentes.
// Objetivos e eventos ficam no painel de tarefas e na aba Eventos.
export function SceneView({ selected, onSelect }: { selected: string | null; onSelect: (n: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const vp = useRef<Viewport3D | null>(null);
  const snap = useWorld();
  const l = useLente();
  const fase = snap.level?.id;

  useEffect(() => {
    const s = new Viewport3D(host.current!);
    vp.current = s;
    s.setLente(lente.get());
    const off = world.onEvent((e) => s.onEvent(e));
    return () => { off(); s.dispose(); };
  }, []);
  // cada fase abre na lente que ensina melhor (viewport: no YAML)
  useEffect(() => { if (fase) lente.set(snap.level?.viewport === 'rede' ? 'rede' : 'fisico'); }, [fase]);
  useEffect(() => { vp.current?.setLente(l); }, [l]);
  useEffect(() => { if (vp.current) vp.current.onSelect = onSelect; }, [onSelect]);
  useEffect(() => { vp.current?.setNodes(snap.nodes, snap.gateway); }, [snap.nodes, snap.gateway]);
  useEffect(() => { vp.current?.setSelected(selected); }, [selected]);

  const onKey = (e: React.KeyboardEvent) => {
    const x = LENTES.find((y) => y.tecla === e.key);
    if (x) lente.set(x.id);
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
      <div className="vp-legend">{LEGENDA[l]}</div>
    </div>
  );
}
