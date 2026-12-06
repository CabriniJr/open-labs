// A Aura: a reputação do produto, contada do jeito da internet. Por dentro é
// a mesma reputação de 0 a 100 da engine; por fora vale ×10 e cada mudança
// grande vira "+30 aura" / "-200 aura" flutuando no console.

/** A Aura que o jogador vê (0 a 1000). */
export const auraDe = (rep: number) => Math.round(Math.max(0, Math.min(100, rep)) * 10);

/** O degrau da Aura, para a cor e o apelido. */
export function nivelDaAura(aura: number): { nome: string; tom: 'ruim' | 'meio' | 'bom' | 'lenda' } {
  if (aura >= 900) return { nome: 'aura infinita', tom: 'lenda' };
  if (aura >= 650) return { nome: 'aura alta', tom: 'bom' };
  if (aura >= 400) return { nome: 'aura ok', tom: 'meio' };
  return { nome: 'aura negativa', tom: 'ruim' };
}

/** Quanto mudou desde a última reação, e se já vale reagir (para não piscar a cada tique). */
export function deltaParaMostrar(acumulado: number): number | null {
  const d = Math.round(acumulado / 10) * 10;
  if (d >= 30 || d <= -50) return d;
  return null;
}

/** O que o Marcão fala numa queda (ou subida) grande. */
export function falaDaAura(delta: number, produto: string): string | null {
  if (delta <= -200) return `**${delta} de aura** pra ${produto}. O cliente viu. O print já está rodando no grupo.`;
  if (delta <= -100) return `${produto} perdeu **${-delta} de aura**. Ainda dá pra recuperar, mas aura sobe de escada e desce de elevador.`;
  if (delta >= 150) return `**+${delta} de aura** pra ${produto}. Estabilidade é o marketing mais barato que existe.`;
  return null;
}
