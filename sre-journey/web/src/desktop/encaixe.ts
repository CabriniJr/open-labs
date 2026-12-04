// Quando a tela do jogo muda de tamanho (maximizou, trocou de monitor, segunda
// tela), as janelas abertas se reencaixam:
// - janela que você não mexeu (está no tamanho padrão da tela antiga) vai para
//   o tamanho padrão da tela nova;
// - janela que você mexeu fica onde está, mas encolhe se não couber e volta
//   para dentro se ficou para fora.
export type G = { x: number; y: number; w: number; h: number };

const MIN_W = 280, MIN_H = 160, BARRA = 34;

export const igual = (a: G, b: G) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.w - b.w) < 2 && Math.abs(a.h - b.h) < 2;

/** Mantém a janela inteira dentro de W×H (H já sem a barra de tarefas). */
export function caber(g: G, W: number, H: number): G {
  const w = Math.max(Math.min(g.w, W), Math.min(MIN_W, W));
  const h = Math.max(Math.min(g.h, H), Math.min(MIN_H, H));
  const x = Math.min(Math.max(0, g.x), Math.max(0, W - w));
  const y = Math.min(Math.max(0, g.y), Math.max(0, H - h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

export function reencaixar(g: G, padraoAntes: G, padraoAgora: G, W: number, Htela: number): G {
  if (igual(g, padraoAntes)) return padraoAgora;
  return caber(g, W, Htela - BARRA);
}
