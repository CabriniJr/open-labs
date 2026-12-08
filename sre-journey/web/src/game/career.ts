// A carreira: o XP da engine vira cargo (capítulo). É a barra de progresso de
// longo prazo do jogo.
import { useEffect, useState } from 'react';
import { api, useWorld, world } from '../world';

export { careerOf, type Career } from './cargo';
import { careerOf, type Career } from './cargo';

/** Recarrega quando uma fase começa ou termina, ou chega XP. */
export function useCareer(): Career | null {
  const snap = useWorld();
  const [c, setC] = useState<Career | null>(null);
  const [n, setN] = useState(0);
  const key = snap.level ? `${snap.level.id}:${snap.level.completed}:${snap.level.stars}` : '';
  useEffect(() => world.onEvent((e) => { if (e.kind === 'xp') setN((x) => x + 1); }), []);
  useEffect(() => {
    Promise.all([api.levels(), api.progresso()]).then(([ls, p]) => setC(careerOf(ls, p))).catch(() => {});
  }, [key, n]);
  return c;
}
