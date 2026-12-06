// A carreira: as estrelas somadas de todas as fases viram um cargo. É a barra
// de progresso de longo prazo do jogo.
import { useEffect, useState } from 'react';
import { api, useWorld } from '../world';

export { RANKS, careerOf, type Career } from './cargo';
import { careerOf, type Career } from './cargo';

/** Recarrega quando uma fase começa ou termina. */
export function useCareer(): Career | null {
  const snap = useWorld();
  const [c, setC] = useState<Career | null>(null);
  const key = snap.level ? `${snap.level.id}:${snap.level.completed}:${snap.level.stars}` : '';
  useEffect(() => { api.levels().then((ls) => setC(careerOf(ls))).catch(() => {}); }, [key]);
  return c;
}
