// Qual é a próxima fase depois desta: primeiro a seguinte do mesmo caminho
// (o mesmo projeto, ou o tutorial), depois qualquer uma liberada e ainda não
// feita. Só fase destravada.
import type { LevelInfo } from '../world';

const caminho = (l: LevelInfo) => l.projeto ?? (l.tutorial ? 'tutorial' : '');

export function proximaFase(levels: LevelInfo[], atual: string): LevelInfo | null {
  const i = levels.findIndex((l) => l.id === atual);
  if (i < 0) return null;
  const depois = levels.slice(i + 1).concat(levels.slice(0, i));
  const livre = (l: LevelInfo) => l.unlocked && !l.trava && l.stars === 0;
  return depois.find((l) => livre(l) && caminho(l) === caminho(levels[i])) ?? depois.find(livre) ?? null;
}
