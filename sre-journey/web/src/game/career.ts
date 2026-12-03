// A carreira: as estrelas somadas de todas as fases viram um cargo. É a barra
// de progresso de longo prazo do jogo.
import { useEffect, useState } from 'react';
import { api, useWorld, type LevelInfo } from '../world';

export const RANKS: [string, number][] = [
  ['Estagiário', 0], ['Júnior I', 3], ['Júnior II', 6], ['Júnior III', 10],
  ['Pleno I', 16], ['Pleno II', 24], ['Sênior', 34], ['Staff', 48],
];

export type Career = { stars: number; max: number; rank: string; next: string | null; nextAt: number; frac: number; levels: LevelInfo[] };

export function careerOf(levels: LevelInfo[]): Career {
  const stars = levels.reduce((a, l) => a + l.stars, 0);
  let i = 0;
  while (i + 1 < RANKS.length && stars >= RANKS[i + 1][1]) i++;
  const [rank, at] = RANKS[i];
  const nx = RANKS[i + 1];
  const frac = nx ? (stars - at) / (nx[1] - at) : 1;
  return { stars, max: levels.length * 3, rank, next: nx?.[0] ?? null, nextAt: nx?.[1] ?? stars, frac, levels };
}

/** Recarrega quando uma fase começa ou termina. */
export function useCareer(): Career | null {
  const snap = useWorld();
  const [c, setC] = useState<Career | null>(null);
  const key = snap.level ? `${snap.level.id}:${snap.level.completed}:${snap.level.stars}` : '';
  useEffect(() => { api.levels().then((ls) => setC(careerOf(ls))).catch(() => {}); }, [key]);
  return c;
}
