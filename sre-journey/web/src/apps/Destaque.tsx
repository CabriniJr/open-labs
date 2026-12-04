// Marca-texto do Livro: uma linha de terminal com as partes circuladas. O foco
// (borda vermelha) passa de uma em uma; o mouse em cima prende o foco.
import { useEffect, useState } from 'react';
import type { Destaque as D } from '../world';

const CORES = ['#e74c3c', '#3a7bd5', '#2a9d4b', '#d68910', '#8e44ad', '#16a085'];

/** Quebra a linha em pedaços: texto solto e as partes, na ordem. */
export function fatiar(d: D): { txt: string; parte?: number }[] {
  const out: { txt: string; parte?: number }[] = [];
  let resto = d.linha;
  d.partes.forEach((p, i) => {
    const k = resto.indexOf(p.trecho);
    if (k < 0) return;
    if (k > 0) out.push({ txt: resto.slice(0, k) });
    out.push({ txt: p.trecho, parte: i });
    resto = resto.slice(k + p.trecho.length);
  });
  if (resto) out.push({ txt: resto });
  return out;
}

export function Destaque({ d, rico }: { d: D; rico: (s: string) => React.ReactNode }) {
  const [auto, setAuto] = useState(0);
  const [mouse, setMouse] = useState<number | null>(null);
  useEffect(() => {
    if (mouse !== null) return;
    const t = setInterval(() => setAuto((n) => (n + 1) % d.partes.length), 2200);
    return () => clearInterval(t);
  }, [mouse, d.partes.length]);
  const foco = mouse ?? auto;
  return (
    <div className="dq">
      <pre className="dq-linha">
        {fatiar(d).map((f, i) => f.parte === undefined ? <span key={i}>{f.txt}</span> : (
          <span key={i} className={`dq-parte${f.parte === foco ? ' foco' : ''}`} style={{ '--c': CORES[f.parte % CORES.length] } as React.CSSProperties}
            onMouseEnter={() => setMouse(f.parte!)} onMouseLeave={() => setMouse(null)}>
            {f.txt}<i>{f.parte + 1}</i>
          </span>
        ))}
      </pre>
      <ol className="dq-notas">
        {d.partes.map((p, i) => (
          <li key={i} className={i === foco ? 'foco' : ''} style={{ '--c': CORES[i % CORES.length] } as React.CSSProperties}
            onMouseEnter={() => setMouse(i)} onMouseLeave={() => setMouse(null)}>
            <span className="dq-n">{i + 1}</span> <code>{p.trecho}</code> {rico(p.nota)}
          </li>
        ))}
      </ol>
    </div>
  );
}
