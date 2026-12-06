// A lente atual do viewport. Fica fora do React para o Marcão saber o que a
// pessoa está vendo ("O que eu tô vendo no 3D?" muda com a lente).
import { useSyncExternalStore } from 'react';
import type { Lente } from './modelo';

let atual: Lente = 'fisico';
const subs = new Set<() => void>();
export const lente = {
  get: () => atual,
  set(l: Lente) { if (l !== atual) { atual = l; subs.forEach((f) => f()); } },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
export const useLente = () => useSyncExternalStore(lente.subscribe, lente.get);
