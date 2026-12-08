// "+30 XP" que sobe e some, a cada evento xp.
import { useEffect, useState } from 'react';
import { world } from '../world';

export function XpFlutuante() {
  const [itens, setItens] = useState<{ k: number; t: string }[]>([]);
  useEffect(() => world.onEvent((e) => {
    if (e.kind !== 'xp') return;
    const k = Date.now();
    setItens((l) => [...l, { k, t: e.text }]);
    setTimeout(() => setItens((l) => l.filter((x) => x.k !== k)), 2200);
  }), []);
  return <div className="xp-voa">{itens.map((x) => <span key={x.k}>{x.t}</span>)}</div>;
}
