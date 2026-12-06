// Em que dimensão o viewport está. Quem manda é a API (o kubectl do
// jogador); clicar no breadcrumb ou num namespace navega por conta própria
// até a próxima mudança vinda da API, que sempre ganha.
import { useSyncExternalStore } from 'react';
import { mesmaDimensao, type Dimensao } from './modelo';

let api: Dimensao = { nivel: 'datacenter' };
let local: Dimensao | null = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

export const dimensao = {
  get: (): Dimensao => local ?? api,
  /** a API mudou: segue ela e esquece a navegação manual */
  daApi(d: Dimensao) {
    if (mesmaDimensao(d, api)) return;
    api = d; local = null; notify();
  },
  /** o jogador clicou: vai, sem mudar o kubectl */
  ir(d: Dimensao) { local = mesmaDimensao(d, api) ? null : d; notify(); },
  /** a navegação manual diverge do kubectl? (para mostrar o comando) */
  manual: () => local !== null,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};

let ultimo: Dimensao = dimensao.get();
export function useDimensao(): Dimensao {
  return useSyncExternalStore(dimensao.subscribe, () => {
    const d = dimensao.get();
    if (!mesmaDimensao(d, ultimo)) ultimo = d;
    return ultimo;
  });
}
