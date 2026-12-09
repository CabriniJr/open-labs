import { useRef, type ReactNode, type PointerEvent as RPE } from 'react';

export type Geom = { x: number; y: number; w: number; h: number };

type Props = {
  title: string;
  icon: string;
  geom: Geom;
  z: number;
  active: boolean;
  min: boolean;
  max: boolean;
  dialog?: boolean;
  onFocus: () => void;
  onGeom: (g: Geom) => void;
  onMin: () => void;
  onMax: () => void;
  onClose: () => void;
  children: ReactNode;
};

const TASK_H = 34;

export function Window(p: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // arrastar e redimensionar: o estilo muda direto no DOM durante o gesto
  // (sem re-render a cada pixel) e o estado só é gravado no fim.
  function gesture(e: RPE, mode: 'move' | 'e' | 's' | 'se') {
    if (p.max || matchMedia('(max-width: 900px)').matches) return;
    if ((e.target as HTMLElement).closest('.wbtns')) return;
    e.preventDefault();
    const el = ref.current!;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, g0 = { ...p.geom };
    let g = g0;
    document.body.classList.add('dragging');
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      g = { ...g0 };
      if (mode === 'move') {
        g.x = Math.min(innerWidth - 80, Math.max(80 - g0.w, g0.x + dx));
        g.y = Math.min(innerHeight - TASK_H - 28, Math.max(0, g0.y + dy));
      }
      if (mode === 'e' || mode === 'se') g.w = Math.max(320, g0.w + dx);
      if (mode === 's' || mode === 'se') g.h = Math.max(180, g0.h + dy);
      Object.assign(el.style, { left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' });
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      document.body.classList.remove('dragging');
      p.onGeom(g);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }

  const style = p.max
    ? { left: 0, top: 0, width: '100%', height: `calc(100% - ${TASK_H}px)`, zIndex: p.z }
    : { left: p.geom.x, top: p.geom.y, width: p.geom.w, height: p.dialog ? 'auto' : p.geom.h, zIndex: p.z };

  return (
    <div
      ref={ref}
      className={`win${p.active ? '' : ' inactive'}${p.min ? ' min' : ''}${p.max ? ' max' : ''}${p.dialog ? ' dialog' : ''}`}
      style={style}
      onPointerDownCapture={p.onFocus}
    >
      <div className="wbar" onPointerDown={(e) => gesture(e, 'move')} onDoubleClick={() => !p.dialog && p.onMax()}>
        <span className="wicon">{p.icon}</span>
        <span className="wtitle">{p.title}</span>
        <span className="wbtns">
          {!p.dialog && <button title="Minimizar" onClick={p.onMin}>_</button>}
          {!p.dialog && <button title="Maximizar" onClick={p.onMax}>□</button>}
          <button className="x" title="Fechar" onClick={p.onClose}>✕</button>
        </span>
      </div>
      <div className="wbody">{p.children}</div>
      {!p.dialog && (
        <>
          <div className="rz rz-e" onPointerDown={(e) => gesture(e, 'e')} />
          <div className="rz rz-s" onPointerDown={(e) => gesture(e, 's')} />
          <div className="rz rz-se" onPointerDown={(e) => gesture(e, 'se')} />
        </>
      )}
    </div>
  );
}
