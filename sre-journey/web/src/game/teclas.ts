// O Marcão tecla junto com o jogador, como os pets de live: cada tecla vira
// uma batida (a mão que desce alterna) e o rótulo dela aparece na chamada.
// Ouve na captura da janela, sem parar o evento: o terminal, o editor e os
// atalhos recebem a tecla do mesmo jeito. Quando quem digita é o Marcão (a
// demonstração da fase), marcaoDigita() faz o mesmo. Liga e desliga no Progresso.
import { useSyncExternalStore } from 'react';

export type Batida = { k: number; lado: 'e' | 'd'; rotulo: string; rastro: string };

const NOMES: Record<string, string> = {
  ' ': '␣', Enter: '⏎', Backspace: '⌫', Tab: '⇥', Escape: 'Esc', Delete: 'Del',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins',
};
const SO_MODIFICADOR = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'Dead', 'Unidentified', 'Process']);
const RASTRO = 10; // caracteres que cabem na tampa do notebook

/** o que aparece na teclinha; null = não conta (só Shift, Ctrl...) */
export function rotuloDe(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'>, senha = false): string | null {
  if (SO_MODIFICADOR.has(e.key)) return null;
  if (senha) return '•';
  const r = NOMES[e.key] ?? e.key;
  if (r.length === 1 && (e.ctrlKey || e.metaKey)) return `Ctrl+${r.toUpperCase()}`;
  if (r.length === 1 && e.altKey) return `Alt+${r.toUpperCase()}`;
  return r;
}

/** a tampa mostra o que foi digitado: letra entra como é, o resto vira símbolo */
export function noRastro(rastro: string, rotulo: string): string {
  if (rotulo === '⌫') return rastro.slice(0, -1);
  if (rotulo === '⏎') return '';
  const c = rotulo === '␣' ? ' ' : rotulo.length === 1 || rotulo === '•' ? rotulo : '';
  return (rastro + c).slice(-RASTRO);
}

const CHAVE = 'sj-marcao-tecla';
let atual: Batida | null = null;
const subs = new Set<() => void>();
const avisa = () => subs.forEach((f) => f());

function bate(rotulo: string, rastro: string) {
  const k = (atual?.k ?? 0) + 1;
  atual = { k, lado: k % 2 ? 'e' : 'd', rotulo, rastro };
  avisa();
}

function aoTeclar(e: KeyboardEvent) {
  if (!teclasLigadas.get()) return;
  const alvo = e.target as HTMLElement | null;
  const r = rotuloDe(e, alvo instanceof HTMLInputElement && alvo.type === 'password');
  if (r) bate(r, noRastro(atual?.rastro ?? '', r));
}

let ouvindo = false;
export const batidas = {
  get: () => atual,
  subscribe(f: () => void) {
    if (!ouvindo && typeof window !== 'undefined') { window.addEventListener('keydown', aoTeclar, true); ouvindo = true; }
    subs.add(f); return () => { subs.delete(f); };
  },
};
/** quando quem digita é o próprio Marcão (a demonstração da fase): o pedaço
 *  de comando que entrou de uma vez vira uma batida, com a última letra na
 *  teclinha; '\n' é o Enter */
export function marcaoDigita(pedaco: string) {
  if (!teclasLigadas.get() || !pedaco) return;
  let rastro = atual?.rastro ?? '', r = '';
  for (const c of pedaco) { r = c === '\n' ? '⏎' : c === ' ' ? '␣' : c; rastro = noRastro(rastro, r); }
  bate(r, rastro);
}
export const useBatida = () => useSyncExternalStore(batidas.subscribe, batidas.get);

const ligSubs = new Set<() => void>();
export const teclasLigadas = {
  get: () => typeof localStorage === 'undefined' || localStorage.getItem(CHAVE) !== 'nao',
  set(v: boolean) { localStorage.setItem(CHAVE, v ? 'sim' : 'nao'); if (!v) { atual = null; avisa(); } ligSubs.forEach((f) => f()); },
  subscribe(f: () => void) { ligSubs.add(f); return () => { ligSubs.delete(f); }; },
};
export const useTeclasLigadas = () => useSyncExternalStore(teclasLigadas.subscribe, teclasLigadas.get);
