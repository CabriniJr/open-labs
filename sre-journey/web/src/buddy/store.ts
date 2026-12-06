// O estado do Marcão, o colega sênior do canto da tela. É uma fila de falas:
// quem quer que ele diga algo chama buddy.say(). Fica fora do React para que a
// engine, o Workspace e o desktop falem com ele sem prop drilling.
import { useSyncExternalStore } from 'react';

export type Mood = 'idle' | 'wave' | 'think' | 'celebrate' | 'shock' | 'point' | 'sleep' | 'smug' | 'roll' | 'facepalm'
  | 'annoyed' | 'angry' | 'furious' | 'suspicious' | 'yawn' | 'drink' | 'dangle' | 'tired'
  | 'thumbs' | 'shrug' | 'laugh' | 'dizzy' | 'dance' | 'blush' | 'sad' | 'typing';
export type Action = { label: string; run: () => void; primary?: boolean };
export type Line = { text: string; mood?: Mood; actions?: Action[] };
export type OutfitId = 'moletom' | 'plantao' | 'dourada' | 'astronauta';
export type Humor = 'zoeiro' | 'familia';
export type Panel = 'menu' | 'roupas' | 'perguntas' | null;
export type CanecaId = 'padrao' | 'esquecida' | 'campeao' | 'manual' | 'pinguim';
export type ChapeuId = 'nenhum' | 'headset' | 'gorro' | 'bone' | 'coroa';

type State = {
  line: Line | null;
  queue: Line[];
  panel: Panel;
  hidden: boolean;
  outfit: OutfitId;
  caneca: CanecaId;
  chapeu: ChapeuId;
  humor: Humor;
  voice: boolean;
  mood: Mood;      // humor de fundo, quando não há fala
  seq: number;     // muda a cada fala nova (reinicia a digitação)
  lastActivity: number;
  anger: number;              // 0 a 100: sobe com erro e demora, desce com acerto
  scene: 'enter' | 'exit' | null;
  away: boolean;              // saiu irritado para tomar café
};

const saved = (() => { try { return JSON.parse(localStorage.getItem('sj-buddy') || '{}'); } catch { return {}; } })();

class Buddy {
  s: State = {
    line: null, queue: [], panel: null, hidden: !!saved.hidden, outfit: saved.outfit || 'moletom', caneca: saved.caneca || 'padrao', chapeu: saved.chapeu || 'nenhum', humor: saved.humor || 'zoeiro', voice: !!saved.voice,
    mood: 'idle', seq: 0, lastActivity: Date.now(), anger: 0, scene: saved.hidden ? null : 'enter', away: false,
  };
  private afterExit: (() => void) | null = null;
  private subs = new Set<() => void>();
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<State>) {
    this.s = { ...this.s, ...p };
    localStorage.setItem('sj-buddy', JSON.stringify({ outfit: this.s.outfit, caneca: this.s.caneca, chapeu: this.s.chapeu, humor: this.s.humor, voice: this.s.voice, hidden: this.s.hidden }));
    this.subs.forEach((f) => f());
  }

  /** Enfileira falas. interrupt troca o que ele está dizendo agora. */
  say(lines: string | Line | (string | Line)[], opts: { interrupt?: boolean; ifIdle?: boolean } = {}) {
    const ls = (Array.isArray(lines) ? lines : [lines]).map((l) => (typeof l === 'string' ? { text: l } : l));
    if (!ls.length) return;
    if (opts.ifIdle && (this.s.line || this.s.queue.length > 1)) return;
    this.s.lastActivity = Date.now();
    if (opts.interrupt || !this.s.line) {
      const [first, ...rest] = ls;
      this.set({ line: first, queue: opts.interrupt ? rest : [...rest, ...this.s.queue], panel: null, seq: this.s.seq + 1, mood: 'idle' });
    } else {
      this.set({ queue: [...this.s.queue, ...ls].slice(-8) });
    }
  }
  get busy() { return !!this.s.line || this.s.queue.length > 0; }
  next() {
    const [n, ...rest] = this.s.queue;
    this.set({ line: n ?? null, queue: rest, seq: this.s.seq + 1 });
  }
  dismiss() { this.set({ line: null, queue: [], panel: null }); }
  panel(p: Panel) { this.set({ panel: p, line: null, queue: [] }); }
  outfit(id: OutfitId) { this.set({ outfit: id }); }
  caneca(id: CanecaId) { this.set({ caneca: id }); }
  chapeu(id: ChapeuId) { this.set({ chapeu: id }); }
  humor(h: Humor) { this.set({ humor: h }); }
  voice(on: boolean) { if (!on) speechSynthesis?.cancel(); this.set({ voice: on }); }
  /** Sai com animação (entra no container) e depois some. */
  hide(then?: () => void) { speechSynthesis?.cancel(); this.afterExit = then ?? (() => this.set({ hidden: true })); this.set({ line: null, queue: [], panel: null, scene: 'exit' }); }
  /** Sem cena: ele simplesmente não está (recusou a chamada três vezes). */
  fora() { this.set({ hidden: true, scene: null, line: null, queue: [], panel: null }); }
  show() { this.set({ hidden: false, away: false, scene: 'enter' }); }
  sceneDone() {
    const s = this.s.scene;
    this.set({ scene: null });
    if (s === 'exit') { const f = this.afterExit; this.afterExit = null; f?.(); }
  }
  /** Larga tudo e vai tomar café; volta sozinho. */
  rageQuit(ms: number, back: () => void) {
    this.hide(() => { this.set({ away: true }); setTimeout(() => { this.set({ away: false, anger: 40, scene: 'enter' }); back(); }, ms); });
  }
  annoy(n: number) { this.set({ anger: Math.max(0, Math.min(100, this.s.anger + n)) }); }
  calm(to = 0) { this.set({ anger: to }); }
  /** Uma pose passageira (bocejo, gole de café). */
  flash(m: Mood, ms: number) { this.set({ mood: m }); setTimeout(() => { if (this.s.mood === m) this.set({ mood: 'idle' }); }, ms); }
  mood(m: Mood) { if (this.s.mood !== m) this.set({ mood: m }); }
  poke() { this.s.lastActivity = Date.now(); if (this.s.mood === 'sleep') this.set({ mood: 'idle' }); }
}

export const buddy = new Buddy();
export const angerLevel = (a: number) => (a < 30 ? 0 : a < 60 ? 1 : a < 85 ? 2 : 3);
export const ANGER_MOOD: Mood[] = ['idle', 'annoyed', 'angry', 'furious'];
export const ANGER_NAME = ['tranquilo', 'impaciente', 'irritado', 'puto'];
export function useBuddy(): State {
  return useSyncExternalStore(buddy.subscribe, () => buddy.s);
}

/** Troca {no}, {porta}, {de} pelos valores do evento. */
export function fill(tpl: string, v: Record<string, string | number | undefined>) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}

// no modo diag, o QA força poses e falas pelo console
if (typeof location !== 'undefined' && location.search.includes('diag')) (window as unknown as { __buddy: Buddy }).__buddy = buddy;
