// A sequência de acertos: cada comando que dá certo (código de saída 0) soma,
// cada objetivo da fase soma 3, um erro apaga. Com sequência, o terminal
// pega fogo: faísca, foguinho, fogo, em chamas. A regra é pura (testada em
// sequencia.test.ts); o fogo é a apps/Foguinho.tsx.
//
// O que não conta (nem soma nem apaga): comando de olhar em volta (ls, cd,
// clear...), Ctrl+C (130), pipe fechado (141) e código desconhecido (-1:
// máquina sem o gancho). Assim não dá para farmar fogo com `ls`.
import { useSyncExternalStore } from 'react';
import type { Ev } from '../world';

export const NIVEIS = [
  { min: 0, nome: '', fala: '' },
  { min: 3, nome: 'faísca', fala: 'Três seguidas sem errar. Tá aquecendo.' },
  { min: 5, nome: 'foguinho', fala: 'Cinco certinhas. **Pegou fogo** o terminal, hein? Não para agora.' },
  { min: 10, nome: 'fogo', fala: 'Dez seguidas! Isso é o tal do **flow**. Ninguém fala com você agora.' },
  { min: 20, nome: 'em chamas', fala: 'VINTE. Fogo azul. Eu já vi sênior que não faz isso numa sexta.' },
] as const;
export type Nivel = 0 | 1 | 2 | 3 | 4;
export const nivelDe = (n: number): Nivel => NIVEIS.reduce<number>((a, x, i) => (n >= x.min ? i : a), 0) as Nivel;

export type Seq = { n: number; recorde: number; apagou?: { n: number; k: number }; subiu?: { nivel: Nivel; k: number } };
export const TRIVIAIS = /^\s*(clear|ls|ll|la|cd|pwd|history|whoami|exit|reset)(\s|$)/;
const NEUTROS = new Set([-1, 130, 141]);

/** o que um evento faz com a sequência (puro) */
export function aplicar(s: Seq, e: Pick<Ev, 'kind' | 'ok' | 'text'> & { code?: number }, k = Date.now()): Seq {
  let n = s.n;
  if (e.kind === 'objective' && e.ok) n += 3;
  else if (e.kind === 'cmd') {
    const c = e.code ?? (e.ok ? 0 : -1);
    if (NEUTROS.has(c) || TRIVIAIS.test(e.text)) return s;
    if (c === 0) n += 1;
    else return n ? { n: 0, recorde: s.recorde, apagou: n >= NIVEIS[1].min ? { n, k } : s.apagou } : s;
  } else return s;
  const antes = nivelDe(s.n), agora = nivelDe(n);
  return { n, recorde: Math.max(s.recorde, n), apagou: s.apagou, subiu: agora > antes ? { nivel: agora, k } : s.subiu };
}

// ---------- a loja de estado (o recorde fica no navegador) ----------
const CHAVE = 'sj-recorde-seq';
let atual: Seq = { n: 0, recorde: typeof localStorage === 'undefined' ? 0 : Number(localStorage.getItem(CHAVE) ?? 0) || 0 };
const subs = new Set<() => void>();
export const sequencia = {
  get: () => atual,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  evento(e: Ev & { code?: number }) {
    const n = aplicar(atual, e);
    if (n === atual) return;
    if (n.recorde > atual.recorde) localStorage.setItem(CHAVE, String(n.recorde));
    atual = n; subs.forEach((f) => f());
  },
  /** fase nova: começa do zero (o recorde fica) */
  zerar() { if (atual.n) { atual = { n: 0, recorde: atual.recorde }; subs.forEach((f) => f()); } },
};
export const useSequencia = () => useSyncExternalStore(sequencia.subscribe, sequencia.get);
