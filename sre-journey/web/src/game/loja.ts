// A loja do seu canto: o catálogo vem da engine (engine/loja.yaml), o que
// você tem e o arranjo do canto também. Os desenhos ficam em apps/empresa/decor.ts.
import type { Posto } from '../apps/empresa/decor';

export type ItemLoja = { id: string; nome: string; desc: string; preco: number; w: number; h: number; parede?: boolean; chao?: boolean };
export type Loja = { itens: ItemLoja[]; tem: Record<string, number> | null; decor: Posto[] | null; certificados: string[]; caixa: number; canto: { w: number; h: number } };

async function post(url: string, body?: unknown): Promise<void> {
  const r = await fetch(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()).trim());
}

export const lojaApi = {
  ver: (): Promise<Loja> => fetch('/api/loja').then((r) => r.json()),
  comprar: (id: string) => post(`/api/loja/comprar/${encodeURIComponent(id)}`),
  decorar: (decor: Posto[]) => post('/api/loja/decor', { decor }),
};

/** o tamanho de um item no canto (o quadro de certificado é 12×9) */
export function tamanho(loja: Pick<Loja, 'itens'>, id: string): { w: number; h: number } {
  const it = loja.itens.find((x) => x.id === id);
  return it ? { w: it.w, h: it.h } : { w: 12, h: 9 };
}

/** quantos ainda dá para pôr no canto (tem menos o que já está lá) */
export function sobrando(loja: Pick<Loja, 'tem' | 'certificados'>, decor: Posto[], id: string): number {
  const tem = id.startsWith('cert:') ? (loja.certificados.includes(id.slice(5)) ? 1 : 0) : (loja.tem?.[id] ?? 0);
  return tem - decor.filter((p) => p.id === id).length;
}

/** encaixa o item no canto (grade de 1 px, sem sair da borda) */
export function encaixar(x: number, y: number, w: number, h: number, canto: { w: number; h: number }): { x: number; y: number } {
  return { x: Math.max(0, Math.min(canto.w - w, Math.round(x - w / 2))), y: Math.max(0, Math.min(canto.h - h, Math.round(y - h / 2))) };
}

/** o item do canto sob o ponto (o de baixo na tela ganha: é o da frente) */
export function itemEm(loja: Pick<Loja, 'itens'>, decor: Posto[], x: number, y: number): number {
  let achou = -1;
  decor.forEach((p, i) => {
    const { w, h } = tamanho(loja, p.id);
    if (x >= p.x && x < p.x + w && y >= p.y && y < p.y + h && (achou < 0 || p.y >= decor[achou].y)) achou = i;
  });
  return achou;
}

/** coleção: quantos itens diferentes você tem, de quantos */
export function colecao(loja: Pick<Loja, 'itens' | 'tem'>): { tem: number; de: number } {
  return { tem: loja.itens.filter((i) => (loja.tem?.[i.id] ?? 0) > 0).length, de: loja.itens.length };
}
