import { useEffect, useRef } from 'react';
import { DatacenterScene } from './Scene3D';
import { useWorld, world } from '../world';

// O viewport 3D: moderno por dentro, sem nada por cima. Objetivos e eventos
// ficam no painel de tarefas e na aba Eventos.
export function SceneView({ selected, onSelect }: { selected: string | null; onSelect: (n: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<DatacenterScene | null>(null);
  const snap = useWorld();

  useEffect(() => {
    const s = new DatacenterScene(host.current!);
    scene.current = s;
    const off = world.onEvent((e) => s.onEvent(e));
    return () => { off(); s.dispose(); };
  }, []);
  useEffect(() => { if (scene.current) scene.current.onSelect = onSelect; }, [onSelect]);
  useEffect(() => { scene.current?.setNodes(snap.nodes); }, [snap.nodes]);
  useEffect(() => { scene.current?.setSelected(selected); }, [selected]);

  return (
    <div className="scene3d">
      <div className="scene-host" ref={host} />
      <div className="vp-legend">● processo&nbsp;&nbsp;◎ porta em LISTEN&nbsp;&nbsp;• conexão TCP&nbsp;&nbsp;·&nbsp;&nbsp;arraste para girar, clique numa máquina</div>
    </div>
  );
}
