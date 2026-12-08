// A conta da carreira, sem React nem rede (dá para testar sozinha). O cargo e
// o XP vêm da engine (/api/progresso, spec 2026-12-08); as estrelas ficam só
// como qualidade das fases.
import type { LevelInfo, Progresso } from '../world';

export type Career = { stars: number; max: number; rank: string; next: string | null; nextAt: number; frac: number; levels: LevelInfo[]; xp: number };

export function careerOf(todas: LevelInfo[], p: Pick<Progresso, 'xp' | 'capitulo' | 'capitulos' | 'frac'>): Career {
  // certificação é estudo, fora do tycoon: as estrelas dela não contam
  const levels = todas.filter((l) => !l.certificacao);
  const stars = levels.reduce((a, l) => a + l.stars, 0);
  const i = p.capitulos.findIndex((c) => c.id === p.capitulo.id);
  const nx = p.capitulos[i + 1];
  return { stars, max: levels.length * 3, rank: p.capitulo.cargo, next: nx?.cargo ?? null, nextAt: nx?.xpDe ?? p.xp, frac: p.frac, levels, xp: p.xp };
}
