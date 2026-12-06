// Para onde o Marcão olha: o mouse em relação ao rosto dele vira uma das 8
// direções dos sprites (eyes_olha_*). Perto demais do rosto, olha para você.
export type Olhar = 'olha_c' | 'olha_b' | 'olha_e' | 'olha_d' | 'olha_ce' | 'olha_cd' | 'olha_be' | 'olha_bd';

const SETORES: Olhar[] = ['olha_d', 'olha_bd', 'olha_b', 'olha_be', 'olha_e', 'olha_ce', 'olha_c', 'olha_cd'];

export function olharPara(dx: number, dy: number): Olhar | null {
  if (Math.hypot(dx, dy) < 28) return null;
  const a = Math.atan2(dy, dx); // 0 = direita, π/2 = baixo (tela)
  return SETORES[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
