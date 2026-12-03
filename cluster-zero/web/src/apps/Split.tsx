import { useRef, useState, type ReactNode } from 'react';

// Divisória arrastável. dir="h": lado a lado; dir="v": um em cima do outro.
export function Split({ dir, initial, min = 0.12, children }: { dir: 'h' | 'v'; initial: number; min?: number; children: [ReactNode, ReactNode] }) {
  const [r, setR] = useState(initial);
  const box = useRef<HTMLDivElement>(null);
  function drag(e: React.PointerEvent) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging');
    const rect = box.current!.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const v = dir === 'h' ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height;
      setR(Math.min(1 - min, Math.max(min, v)));
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  }
  return (
    <div ref={box} className={`split split-${dir}`}>
      <div className="pane" style={{ flexBasis: `${r * 100}%` }}>{children[0]}</div>
      <div className="gutter" onPointerDown={drag} onDoubleClick={() => setR(initial)} title="arraste para redimensionar" />
      <div className="pane" style={{ flexBasis: `${(1 - r) * 100}%` }}>{children[1]}</div>
    </div>
  );
}
