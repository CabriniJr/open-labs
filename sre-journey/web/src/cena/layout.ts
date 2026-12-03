// Onde cada peça fica em cada lente, e por onde passa cada fio. Também puro:
// o mesmo grafo dá sempre o mesmo desenho, e uma máquina nova só abre espaço.
//
// A altura tem significado:
//  - Físico: é o rack de verdade; os cabos sobem para uma bandeja aérea,
//    andam juntos num feixe e descem no switch.
//  - Rede: é a camada. L2 (a bridge, o barramento) embaixo, L3 (os IPs, um
//    card por máquina) no meio, L4 (as portas TCP) em cima.
import { BRIDGE, GATEWAY, fioDe, type Grafo, type Lente } from './modelo';

export type V3 = [number, number, number];
export type Layout = {
  lente: Lente;
  pos: Record<string, V3>;      // hosts, bridge, gateway e portas
  rotas: Record<string, V3[]>;  // fio → pontos, da peça até a bridge
  /** comprimento do barramento (lente Rede) */
  barramento: number;
  camera: { pos: V3; alvo: V3 };
};

// dimensões do rack (o renderizador usa as mesmas)
export const RACK = { w: 1.6, h: 2.6, d: 1.4 };
export const NIVEL = { l2: 0.35, l3: 1.55, l4: 2.85 };
const PONTOS = 48; // toda rota tem o mesmo número de pontos: dá para interpolar entre lentes

export function layoutDe(g: Grafo, lente: Lente): Layout {
  return lente === 'rede' ? rede(g) : fisico(g);
}

// ---------- Físico ----------
function fisico(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const porFila = 4, passo = 3.4;
  const filas = Math.max(1, Math.ceil(n / porFila));
  g.hosts.forEach((h, i) => {
    const fila = Math.floor(i / porFila), naFila = Math.min(porFila, n - fila * porFila), col = i % porFila;
    pos[h.id] = [(col - (naFila - 1) / 2) * passo, 0, -fila * 4.2];
    h.portas.forEach((p, k) => {
      const [x, , z] = pos[h.id];
      pos[p.id] = [x - RACK.w / 2 + 0.32 + (k % 4) * 0.32, RACK.h * 0.56 - Math.floor(k / 4) * 0.26, z + RACK.d / 2 + 0.03];
    });
  });
  const sw: V3 = [0, 0.12, 3.4];
  pos[BRIDGE] = sw;
  const largura = Math.min(porFila, Math.max(1, n)) * passo;
  pos[GATEWAY] = [largura / 2 + 1.2, 0, 3.6];

  // bandeja: cada cabo sobe atrás do rack, vai pela bandeja até o tronco
  // (x = 0) e desce junto com os outros, lado a lado, no switch
  const bandeja = RACK.h + 0.55;
  g.hosts.forEach((h, i) => {
    const [x, , z] = pos[h.id];
    const off = (i - (n - 1) / 2) * 0.07; // o feixe: cabos lado a lado
    const zb = z - RACK.d / 2 - 0.25;
    rotas[fioDe(h.id)] = reamostrar(arredondar([
      [x + 0.3, RACK.h - 0.1, z - RACK.d / 2 + 0.05], [x + 0.3, bandeja + i * 0.04, zb], [off, bandeja + i * 0.04, zb],
      [off, bandeja + i * 0.04, sw[2] - 0.5], [off, sw[1] + 0.12, sw[2] - 0.5], [off, sw[1] + 0.12, sw[2] - 0.3],
    ], 0.35));
  });
  const [gx, , gz] = pos[GATEWAY];
  rotas[fioDe(GATEWAY)] = reamostrar(arredondar([[gx, 0.04, gz], [gx, 0.04, sw[2]], [sw[0] + 1.1, 0.04, sw[2]], [sw[0] + 1.1, sw[1], sw[2]]], 0.4));

  const alcance = Math.max(8, largura + 6) + (filas - 1) * 3;
  return { lente: 'fisico', pos, rotas, barramento: 0, camera: { pos: [alcance * 0.62, alcance * 0.68, alcance * 0.95], alvo: [0, 0.9, 0.6 - (filas - 1) * 2] } };
}

// ---------- Rede ----------
function rede(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const passo = 3.7;
  // as máquinas numa linha só, o gateway na ponta: é um barramento
  const xs = g.hosts.map((_, i) => (i - n / 2) * passo); // deixa uma vaga à direita para o gateway
  g.hosts.forEach((h, i) => {
    pos[h.id] = [xs[i], NIVEL.l3, 0];
    const m = h.portas.length;
    h.portas.forEach((p, k) => { pos[p.id] = [xs[i] + (k - (m - 1) / 2) * 0.78, NIVEL.l4, 0]; });
  });
  const gx = (n / 2) * passo + 0.4;
  pos[GATEWAY] = [gx, NIVEL.l3, 0];
  const x0 = Math.min(...xs, gx) - 1.4, x1 = gx + 1.4;
  pos[BRIDGE] = [(x0 + x1) / 2, NIVEL.l2, 0];
  for (const id of [...g.hosts.map((h) => h.id), GATEWAY]) {
    const [x] = pos[id];
    rotas[fioDe(id)] = reamostrar(arredondar([[x, NIVEL.l3 - 0.42, 0], [x, NIVEL.l2, 0], [pos[BRIDGE][0], NIVEL.l2, 0]], 0.25));
  }
  const largura = x1 - x0;
  // enquadra o barramento e os nomes das camadas, que ficam à esquerda dele
  const dist = Math.max(9.5, (largura + 3.5) * 0.98);
  const cx = pos[BRIDGE][0] - 1.3;
  return { lente: 'rede', pos, rotas, barramento: largura, camera: { pos: [cx, 4.2, dist], alvo: [cx, 1.55, 0] } };
}

// ---------- geometria das rotas ----------

/** Cantos arredondados: troca cada quina por um arco de raio r. */
export function arredondar(pts: V3[], r: number): V3[] {
  if (pts.length < 3) return pts;
  const out: V3[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const la = dist(a, b), lc = dist(b, c);
    const rr = Math.min(r, la / 2, lc / 2);
    if (rr < 1e-3) { out.push(b); continue; }
    const p = lerp3(b, a, rr / la), q = lerp3(b, c, rr / lc);
    for (let k = 0; k <= 6; k++) { // Bézier quadrática de p a q com controle em b
      const t = k / 6, u = 1 - t;
      out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1], u * u * p[2] + 2 * u * t * b[2] + t * t * q[2]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** N pontos igualmente espaçados ao longo da linha. */
export function reamostrar(pts: V3[], n = PONTOS): V3[] {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + dist(pts[i - 1], pts[i]));
  const total = acc[acc.length - 1] || 1;
  const out: V3[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const s = (k / (n - 1)) * total;
    while (j < acc.length - 1 && acc[j] < s) j++;
    const seg = acc[j] - acc[j - 1] || 1;
    out.push(lerp3(pts[j - 1], pts[j], (s - acc[j - 1]) / seg));
  }
  return out;
}

export function lerp3(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function dist(a: V3, b: V3) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

/** Caminho de uma conexão: sai da origem, passa pela bridge, chega na porta. */
export function caminho(l: Layout, de: string, para: string, porta?: string): V3[] {
  const a = l.rotas[fioDe(de)], b = l.rotas[fioDe(para)];
  if (!a || !b) return [];
  const fim = porta && l.pos[porta] ? [l.pos[porta]] : [];
  return [...a, ...[...b].reverse(), ...fim];
}
