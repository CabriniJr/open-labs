// Os efeitos do escritório: moedas quando entra grana, confete na promoção e
// no certificado, brilho quando chega item novo no canto, fumaça quando sai
// dinheiro. Tudo em pixels da cena, pintado por cima, e some sozinho.
type Ctx = CanvasRenderingContext2D;
export type Tipo = 'moeda' | 'confete' | 'brilho' | 'fumaca' | 'texto';
export type Particula = { tipo: Tipo; x: number; y: number; vx: number; vy: number; nasce: number; vida: number; cor: string; txt?: string };

const CONFETE = ['#ff3b3b', '#ffd12a', '#35d46a', '#3aa0ff', '#e84393', '#ff9f1a'];
const MAX = 220;

export function emitir(ps: Particula[], tipo: Tipo, x: number, y: number, t: number, n: number, txt?: string) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random();
    const p: Particula = tipo === 'moeda' ? { tipo, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 18, vy: -30 - v * 20, nasce: t + i * 0.05, vida: 1.2, cor: '#ffd12a' }
      : tipo === 'confete' ? { tipo, x, y, vx: Math.cos(a) * (20 + v * 50), vy: -20 - Math.abs(Math.sin(a)) * 50, nasce: t, vida: 1.8 + v, cor: CONFETE[i % CONFETE.length] }
      : tipo === 'brilho' ? { tipo, x: x + Math.cos(a) * v * 14, y: y + Math.sin(a) * v * 10, vx: 0, vy: -6, nasce: t + v * 0.4, vida: 0.8, cor: i % 2 ? '#fff6b0' : '#ffffff' }
      : tipo === 'fumaca' ? { tipo, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 6, vy: -10 - v * 6, nasce: t + i * 0.08, vida: 1.6, cor: '#8a8496' }
      : { tipo, x, y, vx: 0, vy: -14, nasce: t, vida: 1.8, cor: '#7dff9a', txt };
    if (tipo === 'texto' && i > 0) break;
    ps.push(p);
  }
  if (ps.length > MAX) ps.splice(0, ps.length - MAX);
}

/** anda e pinta; devolve as que ainda estão vivas */
export function pintarParticulas(c: Ctx, ps: Particula[], t: number): Particula[] {
  const vivas: Particula[] = [];
  for (const p of ps) {
    const d = t - p.nasce;
    if (d > p.vida) continue;
    vivas.push(p);
    if (d < 0) continue;
    const g = p.tipo === 'moeda' ? 70 : p.tipo === 'confete' ? 60 : 0;
    const x = p.x + p.vx * d, y = p.y + p.vy * d + 0.5 * g * d * d, fim = 1 - d / p.vida;
    c.globalAlpha = Math.min(1, fim * 2);
    if (p.tipo === 'moeda') {
      const gira = Math.floor(t * 10 + p.nasce * 7) % 3;
      c.fillStyle = '#b8860b'; c.fillRect(Math.round(x), Math.round(y), gira === 1 ? 1 : 3, 3);
      c.fillStyle = p.cor; c.fillRect(Math.round(x), Math.round(y), gira === 1 ? 1 : 2, 2);
    } else if (p.tipo === 'confete') {
      c.fillStyle = p.cor; c.fillRect(Math.round(x), Math.round(y), Math.floor(t * 8 + p.nasce * 9) % 2 ? 2 : 1, 1);
    } else if (p.tipo === 'brilho') {
      const s = Math.round(fim * 2); c.fillStyle = p.cor;
      c.fillRect(Math.round(x) - s, Math.round(y), s * 2 + 1, 1); c.fillRect(Math.round(x), Math.round(y) - s, 1, s * 2 + 1);
    } else if (p.tipo === 'fumaca') {
      const s = 2 + Math.round((1 - fim) * 3); c.fillStyle = p.cor; c.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    } else if (p.txt) {
      c.font = 'bold 6px monospace'; c.fillStyle = '#000'; c.fillText(p.txt, Math.round(x) + 1, Math.round(y) + 1);
      c.fillStyle = p.cor; c.fillText(p.txt, Math.round(x), Math.round(y));
    }
  }
  c.globalAlpha = 1;
  return vivas;
}

/** a luz do expediente (9h às 17h, fração 0..1): de manhã um azul frio,
 * no fim da tarde o sol laranja entrando pela janela */
export function luzDoDia(c: Ctx, W: number, H: number, fracao: number) {
  const h = 9 + fracao * 8;
  const manha = h < 10 ? 1 - (h - 9) : 0, tarde = h > 15 ? Math.min(1, (h - 15) / 2) : 0;
  if (manha > 0) { c.fillStyle = `rgba(60,90,160,${(manha * 0.14).toFixed(3)})`; c.fillRect(0, 0, W, H); }
  if (tarde > 0) { c.fillStyle = `rgba(255,130,40,${(tarde * 0.16).toFixed(3)})`; c.fillRect(0, 0, W, H); }
}

/** de onde sai o dinheiro do evento: "+R$ 1.234" vira o texto que sobe */
export function valorDoTexto(txt: string): string | undefined {
  const m = txt.match(/[+-]?\s?R\$\s?[\d.,]+/);
  return m ? m[0].replace(/\s/g, ' ') : undefined;
}
