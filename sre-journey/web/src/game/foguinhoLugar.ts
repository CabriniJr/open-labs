// Onde o foguinho acende: no pé do terminal (o padrão) ou no quarto do
// Marcão, na janelinha de vídeo dele. Escolha do jogador, guardada no
// navegador; o painel Progresso troca.
import { useSyncExternalStore } from 'react';

export type LugarFogo = 'terminal' | 'marcao';
const CHAVE = 'sj-foguinho-lugar';
const ouvintes = new Set<() => void>();

export const lugarFogo = {
  get: (): LugarFogo => (localStorage.getItem(CHAVE) === 'marcao' ? 'marcao' : 'terminal'),
  set(l: LugarFogo) { localStorage.setItem(CHAVE, l); ouvintes.forEach((f) => f()); },
  subscribe(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
};

export const useLugarFogo = () => useSyncExternalStore(lugarFogo.subscribe, lugarFogo.get);
