// A conta do Progresso (sem React): junta campanha, cargo, certificações,
// conquistas, coleção e o foguinho num número só, e diz o próximo passo.
import type { LevelInfo } from '../world';

export type Frente = { id: string; titulo: string; ico: string; tem: number; de: number; detalhe?: string; app?: string };

export const fracao = (f: Pick<Frente, 'tem' | 'de'>) => (f.de > 0 ? Math.max(0, Math.min(1, f.tem / f.de)) : 0);

/** o total: média das frentes (cada uma pesa igual, para não premiar só farmar estrela) */
export function total(frentes: Frente[]): number {
  const v = frentes.filter((f) => f.de > 0);
  return v.length ? v.reduce((a, f) => a + fracao(f), 0) / v.length : 0;
}

/** a campanha por ato: estrelas feitas de quantas */
export function porAto(levels: LevelInfo[]): { ato: number; titulo: string; estrelas: number; max: number; fases: number; feitas: number }[] {
  const m = new Map<number, { ato: number; titulo: string; estrelas: number; max: number; fases: number; feitas: number }>();
  for (const l of levels) {
    if (l.certificacao) continue;
    const a = m.get(l.ato) ?? { ato: l.ato, titulo: l.atoTitulo, estrelas: 0, max: 0, fases: 0, feitas: 0 };
    a.estrelas += l.stars; a.max += 3; a.fases++; if (l.stars > 0) a.feitas++;
    m.set(l.ato, a);
  }
  return [...m.values()].sort((a, b) => a.ato - b.ato);
}

/** a frente mais atrasada que ainda tem o que fazer: o próximo passo */
export function maisAtrasada(frentes: Frente[]): Frente | undefined {
  return frentes.filter((f) => f.de > 0 && f.tem < f.de).sort((a, b) => fracao(a) - fracao(b))[0];
}
