// A conta da carreira, sem React nem rede (dá para testar sozinha).
import type { LevelInfo } from '../world';

export const RANKS: [string, number][] = [
  ['Estagiário', 0], ['Júnior I', 3], ['Júnior II', 6], ['Júnior III', 10],
  ['Pleno I', 16], ['Pleno II', 24], ['Sênior', 34], ['Staff', 48],
];

export type Career = { stars: number; max: number; rank: string; next: string | null; nextAt: number; frac: number; levels: LevelInfo[] };

export function careerOf(todas: LevelInfo[]): Career {
  // certificação é estudo, fora do tycoon: as estrelas dela não viram cargo
  const levels = todas.filter((l) => !l.certificacao);
  const stars = levels.reduce((a, l) => a + l.stars, 0);
  let i = 0;
  while (i + 1 < RANKS.length && stars >= RANKS[i + 1][1]) i++;
  const [rank, at] = RANKS[i];
  const nx = RANKS[i + 1];
  const frac = nx ? (stars - at) / (nx[1] - at) : 1;
  return { stars, max: levels.length * 3, rank, next: nx?.[0] ?? null, nextAt: nx?.[1] ?? stars, frac, levels };
}
