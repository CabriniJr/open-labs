// O estado do Marcão, o colega sênior do canto da tela. É uma fila de falas:
// quem quer que ele diga algo chama buddy.say(). Fica fora do React para que a
// engine, o Workspace e o desktop falem com ele sem prop drilling.
import { useSyncExternalStore } from 'react';

export type Mood = 'idle' | 'wave' | 'think' | 'celebrate' | 'shock' | 'point' | 'sleep';
export type Action = { label: string; run: () => void; primary?: boolean };
export type Line = { text: string; mood?: Mood; actions?: Action[] };
export type SkinId = 'marcao' | 'cachorro' | 'macaco' | 'polvo';
export type Panel = 'menu' | 'skins' | 'perguntas' | null;

type State = {
  line: Line | null;
  queue: Line[];
  panel: Panel;
  hidden: boolean;
  skin: SkinId;
  voice: boolean;
  mood: Mood;      // humor de fundo, quando não há fala
  seq: number;     // muda a cada fala nova (reinicia a digitação)
  lastActivity: number;
};

const saved = (() => { try { return JSON.parse(localStorage.getItem('sj-buddy') || '{}'); } catch { return {}; } })();

class Buddy {
  s: State = {
    line: null, queue: [], panel: null, hidden: !!saved.hidden, skin: saved.skin || 'marcao', voice: !!saved.voice,
    mood: 'idle', seq: 0, lastActivity: Date.now(),
  };
  private subs = new Set<() => void>();
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<State>) {
    this.s = { ...this.s, ...p };
    localStorage.setItem('sj-buddy', JSON.stringify({ skin: this.s.skin, voice: this.s.voice, hidden: this.s.hidden }));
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
  skin(id: SkinId) { this.set({ skin: id }); }
  voice(on: boolean) { if (!on) speechSynthesis?.cancel(); this.set({ voice: on }); }
  hide() { speechSynthesis?.cancel(); this.set({ hidden: true, line: null, queue: [], panel: null }); }
  show() { this.set({ hidden: false }); }
  mood(m: Mood) { if (this.s.mood !== m) this.set({ mood: m }); }
  poke() { this.s.lastActivity = Date.now(); if (this.s.mood === 'sleep') this.set({ mood: 'idle' }); }
}

export const buddy = new Buddy();
export function useBuddy(): State {
  return useSyncExternalStore(buddy.subscribe, () => buddy.s);
}

/** Troca {no}, {porta}, {de} pelos valores do evento. */
export function fill(tpl: string, v: Record<string, string | number | undefined>) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}
