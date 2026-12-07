// O teclado do celular: as teclas que o teclado do Android não tem (Esc, Tab,
// setas) e os modificadores presos. Ctrl e Alt valem para a próxima tecla,
// venha ela da barra ou do teclado do sistema; dois toques travam até o
// próximo toque.

export type Mod = 'solto' | 'uma' | 'preso';
export type Mods = { ctrl: Mod; alt: Mod };

/** Manda bytes prontos para o terminal da máquina. */
export function enviar(data: string, no?: string) {
  window.dispatchEvent(new CustomEvent('sj-tecla', { detail: { data, no } }));
}

/** Ctrl + uma tecla, como o terminal entende (Ctrl+C = 0x03). */
export function comCtrl(c: string): string {
  if (c.length !== 1) return c;
  const u = c.toUpperCase();
  if (u >= 'A' && u <= 'Z') return String.fromCharCode(u.charCodeAt(0) - 64);
  const extra: Record<string, string> = { '[': '\x1b', '\\': '\x1c', ']': '\x1d', '^': '\x1e', '_': '\x1f', ' ': '\x00', '?': '\x7f', '/': '\x1f' };
  return extra[c] ?? c;
}

/** Aplica os modificadores ao que foi digitado; diz se eles foram gastos. */
export function aplicar(d: string, m: Mods): { saida: string; gastou: boolean } {
  if (m.ctrl === 'solto' && m.alt === 'solto') return { saida: d, gastou: false };
  let s = d;
  if (m.ctrl !== 'solto') s = SETAS_CTRL[d] ?? comCtrl(d);
  if (m.alt !== 'solto') s = '\x1b' + s;
  return { saida: s, gastou: true };
}

/** Os próximos modificadores depois de uma tecla: "uma" solta, "preso" fica. */
export function depois(m: Mods): Mods {
  return { ctrl: m.ctrl === 'uma' ? 'solto' : m.ctrl, alt: m.alt === 'uma' ? 'solto' : m.alt };
}

/** Um toque: solto → uma → preso → solto. */
export function alternar(x: Mod): Mod {
  return x === 'solto' ? 'uma' : x === 'uma' ? 'preso' : 'solto';
}

export const SETA = { esq: '\x1b[D', dir: '\x1b[C', cima: '\x1b[A', baixo: '\x1b[B' };
const SETAS_CTRL: Record<string, string> = { '\x1b[D': '\x1b[1;5D', '\x1b[C': '\x1b[1;5C', '\x1b[A': '\x1b[1;5A', '\x1b[B': '\x1b[1;5B' };

/** Os comandos que a página manda anotar: o que vai entre crases, até o 1º espaço depois do nome. */
export function atalhosDe(linhas: string[]): string[] {
  const out: string[] = [];
  for (const l of linhas) {
    for (const m of l.matchAll(/`([^`]+)`/g)) {
      const c = m[1].trim();
      if (c && !out.includes(c) && c.length <= 40) out.push(c);
    }
  }
  return out;
}
