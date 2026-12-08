// As contas do painel de carreira (sem React): agrupar o domínio, o próximo
// passo do loop e os rótulos. O número vem da engine (/api/progresso).
import type { Estagio, HabInfo, Progresso } from '../world';

export const ESTAGIOS = ['nova', 'vista', 'praticada', 'dominada'] as const;
export const BOLINHA = ['○', '◔', '◑', '●'] as const;
export const rotuloEstagio = (e: Estagio) => ESTAGIOS[e];

export function porArea(habs: HabInfo[]): { area: string; habs: HabInfo[] }[] {
  const m = new Map<string, HabInfo[]>();
  for (const h of habs) m.set(h.area, [...(m.get(h.area) ?? []), h]);
  return [...m.entries()].map(([area, habs]) => ({ area, habs }));
}

export type Passo = { tipo: 'plantao' | 'chefao' | 'promocao' | 'fase'; texto: string };

/** revisões vencidas → chefão (barra cheia) → promoção (chefão vencido) → próxima fase */
export function proximoPasso(p: Progresso): Passo {
  if (p.vencidas > 0) return { tipo: 'plantao', texto: `🚨 ${p.vencidas} ${p.vencidas === 1 ? 'revisão vencendo' : 'revisões vencendo'}` };
  if (p.frac >= 1 && p.chefao && !p.chefoes[p.capitulo.id]) return { tipo: 'chefao', texto: '👑 O chefão do capítulo te espera' };
  if (p.frac >= 1) return { tipo: 'promocao', texto: '📈 Hora de pedir a promoção (PDI ou entrevista)' };
  return { tipo: 'fase', texto: '🗺️ A próxima fase do capítulo' };
}
