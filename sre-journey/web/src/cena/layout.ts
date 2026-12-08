// Onde cada peça fica em cada lente, e por onde passa cada fio. Também puro:
// o mesmo grafo dá sempre o mesmo desenho, e uma máquina nova só abre espaço.
//
// A altura tem significado:
//  - Físico: o padrão de um datacenter. Cada máquina é um servidor 2U num
//    rack, de cima para baixo pela ordem do nome; o switch é o 1U no topo do
//    primeiro rack (top-of-rack). Os cabos descem pelo canal lateral do rack;
//    os de outros racks passam pela bandeja aérea.
//  - Rede: a camada. L2 (a bridge, o barramento) embaixo, L3 (um card por
//    IP) no meio, L4 (as portas TCP) em cima.
//  - Docker: o que cada máquina é de verdade aqui. Um container (caixa de
//    vidro) em cima do Docker Engine da sua máquina; os processos dentro; as
//    portas no teto; a rede sj-net passando na frente. É o Node do Kubernetes
//    sem o cluster: a mesma planta, um degrau de abstração abaixo.
//  - Kubernetes: a abstração. O Node é a base, os Pods ficam em cima dele, e
//    a porta do container no Pod; a rede do cluster passa por baixo.
//
// Toda peça tem posição em todas as lentes (as que não existem numa lente
// saem de dentro da peça-mãe), e toda rota tem o mesmo número de pontos: é o
// que permite levar uma lente à outra animando.
import { BRIDGE, CONTROL_PLANE, GATEWAY, MOTOR, fioDe, type Grafo, type Lente } from './modelo';

export type V3 = [number, number, number];
export type Layout = {
  lente: Lente;
  pos: Record<string, V3>;      // hosts, bridge, gateway, portas, pods, racks
  rotas: Record<string, V3[]>;  // fio → pontos, da peça até a bridge
  racks: number;
  /** comprimento do barramento (Rede, Docker e Kubernetes) */
  barramento: number;
  /** largura da laje do Docker Engine (só na lente Docker) */
  motor: number;
  camera: { pos: V3; alvo: V3 };
  /** enquadramento da vista chapada (2D, ortográfica, de frente) */
  /** vista chapada: o centro e quanto precisa caber, em altura e em largura */
  plano: { alvo: V3; meiaAltura: number; meiaLargura: number };
};

export const SERVIDOR = { w: 1.6, h: 0.3, d: 1.0 };
export const RACK = { w: 1.9, h: 3.0, d: 1.2, porRack: 6, passo: 2.5 };
export const SWITCH_Y = RACK.h - 0.28;
export const NIVEL = { l2: 0.35, l3: 1.55, l4: 2.85 };
export const K8S = { base: 0.4, pod: 1.15, porta: 1.95, rede: 0.08, passo: 4.0 };
export const CARD = 2.9;
/** lente Docker: laje do engine, container (de base a teto), processos dentro, portas no teto */
export const DOCKER = { laje: 0.1, base: 0.22, alto: 1.3, proc: 0.62, porta: 1.95, rede: 0.08, passo: 3.6, fundo: 1.5 };
const PONTOS = 48;

export const rackId = (i: number) => `rack:${i}`;

export function layoutDe(g: Grafo, lente: Lente): Layout {
  const f = fisico(g);
  if (lente === 'fisico') return f;
  const l = lente === 'rede' ? rede(g) : lente === 'docker' ? docker(g) : kubernetes(g);
  // racks que não existem nesta lente ficam onde estavam (e encolhem)
  for (let i = 0; i < f.racks; i++) l.pos[rackId(i)] ??= f.pos[rackId(i)];
  return l;
}

// ---------- Físico ----------
function fisico(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const racks = Math.max(1, Math.ceil(n / RACK.porRack));
  const xr = (r: number) => (r - (racks - 1) / 2) * RACK.passo;
  for (let r = 0; r < racks; r++) pos[rackId(r)] = [xr(r), 0, 0];
  const frente = SERVIDOR.d / 2 + 0.02;

  g.hosts.forEach((h, i) => {
    const r = Math.floor(i / RACK.porRack), s = i % RACK.porRack;
    const y = SWITCH_Y - 0.5 - s * (SERVIDOR.h + 0.08);
    pos[h.id] = [xr(r), y, 0];
    h.portas.forEach((p, k) => { pos[p.id] = [xr(r) + 0.2 + (k % 4) * 0.18, y, frente]; });
    h.pods.forEach((p) => { pos[p.id] = pos[h.id]; });
  });
  const x0 = xr(0);
  pos[BRIDGE] = [x0, SWITCH_Y, 0];
  pos[CONTROL_PLANE] = [x0, SWITCH_Y, 0];
  pos[MOTOR] = [x0, 0, 0];
  const xFim = xr(racks - 1) + RACK.w / 2;
  pos[GATEWAY] = [xFim + 1.9, 0, -0.6];

  // cada cabo sai de trás do servidor, vai pelo canal do lado direito do rack
  // (lado a lado, um feixe) e entra na sua porta do switch, por trás
  const canal = (r: number) => xr(r) + RACK.w / 2 + 0.12;
  const bandeja = RACK.h + 0.35;
  const portaSw = (i: number) => x0 - 0.7 + (i % 12) * 0.12;
  const zTras = -SERVIDOR.d / 2 - 0.08;
  g.hosts.forEach((h, i) => {
    const r = Math.floor(i / RACK.porRack);
    const [x, y] = pos[h.id];
    const dz = zTras - (i % RACK.porRack) * 0.045;
    const pts: V3[] = [[x + 0.5, y, zTras + 0.05], [x + 0.5, y, dz], [canal(r), y, dz]];
    if (r === 0) pts.push([canal(0), SWITCH_Y, dz]);
    else pts.push([canal(r), bandeja, dz], [canal(0), bandeja, dz], [canal(0), SWITCH_Y, dz]);
    pts.push([portaSw(i), SWITCH_Y, dz], [portaSw(i), SWITCH_Y, zTras + 0.05]);
    rotas[fioDe(h.id)] = reamostrar(arredondar(pts, 0.16));
  });
  const [gx, , gz] = pos[GATEWAY];
  const dzg = zTras - 0.3;
  rotas[fioDe(GATEWAY)] = reamostrar(arredondar([
    [gx, 0.04, gz], [gx, 0.04, dzg], [canal(0) + 0.1, 0.04, dzg], [canal(0) + 0.1, SWITCH_Y, dzg],
    [portaSw(n), SWITCH_Y, dzg], [portaSw(n), SWITCH_Y, zTras + 0.05],
  ], 0.25));

  const largura = xFim - xr(0) + RACK.w + 2.5;
  const dist = Math.max(8.6, largura * 1.15);
  const cx = (xr(0) + xFim + 1.5) / 2;
  return {
    lente: 'fisico', pos, rotas, racks, barramento: 0, motor: 0,
    camera: { pos: [cx + dist * 0.42, RACK.h * 1.15, dist * 0.92], alvo: [cx, RACK.h * 0.52, 0] },
    plano: { alvo: [cx, RACK.h * 0.55, 0], meiaAltura: 2.4, meiaLargura: Math.max(cx - (xr(0) - RACK.w / 2 - 2.7), gx + 1.1 - cx) },
  };
}

// ---------- Rede ----------
function rede(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const passo = 3.7;
  // as máquinas numa linha só, o gateway na ponta: é um barramento
  const xs = g.hosts.map((_, i) => (i - n / 2) * passo);
  g.hosts.forEach((h, i) => {
    pos[h.id] = [xs[i], NIVEL.l3, 0];
    const m = h.portas.length;
    h.portas.forEach((p, k) => { pos[p.id] = [xs[i] + (k - (m - 1) / 2) * 0.78, NIVEL.l4, 0]; });
    h.pods.forEach((p) => { pos[p.id] = pos[h.id]; });
  });
  const gx = (n / 2) * passo + 0.4;
  pos[GATEWAY] = [gx, NIVEL.l3, 0];
  const x0 = Math.min(...xs, gx) - 1.4, x1 = gx + 1.4;
  pos[BRIDGE] = [(x0 + x1) / 2, NIVEL.l2, 0];
  pos[CONTROL_PLANE] = pos[BRIDGE];
  pos[MOTOR] = [pos[BRIDGE][0], 0, 0];
  for (const id of [...g.hosts.map((h) => h.id), GATEWAY]) {
    const [x] = pos[id];
    rotas[fioDe(id)] = reamostrar(arredondar([[x, NIVEL.l3 - 0.45, 0], [x, NIVEL.l2, 0], [pos[BRIDGE][0], NIVEL.l2, 0]], 0.25));
  }
  const largura = x1 - x0;
  // enquadra o barramento e os nomes das camadas, que ficam à esquerda dele
  const dist = Math.max(9.5, (largura + 3.5) * 0.98);
  const cx = pos[BRIDGE][0] - 1.3;
  return {
    lente: 'rede', pos, rotas, racks: 0, barramento: largura, motor: 0,
    camera: { pos: [cx, 4.2, dist], alvo: [cx, 1.55, 0] },
    plano: { alvo: [cx, 1.6, 0], meiaAltura: 2.2, meiaLargura: Math.max(cx - (x0 - 2.3), x1 + 0.3 - cx) },
  };
}

// ---------- Kubernetes ----------
function kubernetes(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const xs = g.hosts.map((_, i) => (i - (n - 1) / 2) * K8S.passo);
  g.hosts.forEach((h, i) => {
    pos[h.id] = [xs[i], K8S.base, 0];
    const m = h.pods.length;
    h.pods.forEach((p, k) => { pos[p.id] = [xs[i] + (k - (m - 1) / 2) * 0.95, K8S.pod, 0]; });
    // a porta mora no Pod do processo dono; sem dono conhecido, no Node
    const soltas = h.portas.filter((p) => !p.pod);
    h.portas.forEach((p) => {
      if (p.pod) {
        const irmas = h.portas.filter((q) => q.pod === p.pod);
        pos[p.id] = [pos[p.pod][0] + (irmas.indexOf(p) - (irmas.length - 1) / 2) * 0.5, K8S.porta, 0];
      } else {
        pos[p.id] = [xs[i] + 1.1 + soltas.indexOf(p) * 0.5, K8S.base + 0.45, 0.55];
      }
    });
  });
  const xMin = (xs[0] ?? 0) - K8S.passo / 2, xMax = (xs[n - 1] ?? 0) + K8S.passo / 2;
  pos[CONTROL_PLANE] = [xMin - 1.6, K8S.base, 0];
  pos[GATEWAY] = [xMax + 1.8, K8S.base + 0.5, 1.4];
  const x0 = pos[CONTROL_PLANE][0] - 1.2, x1 = xMax + 0.6;
  pos[BRIDGE] = [(x0 + x1) / 2, K8S.rede, 1.25];
  pos[MOTOR] = [(xMin + xMax) / 2, 0, 0];
  for (const h of g.hosts) {
    const [x] = pos[h.id];
    rotas[fioDe(h.id)] = reamostrar(arredondar([[x, K8S.base - 0.12, 0.8], [x, K8S.rede, 1.25], [pos[BRIDGE][0], K8S.rede, 1.25]], 0.2));
  }
  const [gx, gy, gz] = pos[GATEWAY];
  rotas[fioDe(GATEWAY)] = reamostrar(arredondar([[gx, gy - 0.45, gz], [gx, K8S.rede, gz], [gx, K8S.rede, 1.25], [pos[BRIDGE][0], K8S.rede, 1.25]], 0.2));
  const xd = gx + 1.3; // a borda direita do card "você"
  const largura = xd - x0;
  const cx = (x0 + xd) / 2;
  const dist = Math.max(10, largura * 1.1);
  return {
    lente: 'k8s', pos, rotas, racks: 0, barramento: x1 - x0, motor: 0,
    camera: { pos: [cx + 1.2, dist * 0.68, dist * 0.82], alvo: [cx, 0.8, 0.3] },
    plano: { alvo: [cx, 1.1, 0], meiaAltura: 2.2, meiaLargura: largura / 2 + 0.3 },
  };
}

// ---------- Docker ----------
function docker(g: Grafo): Layout {
  const pos: Record<string, V3> = {};
  const rotas: Record<string, V3[]> = {};
  const n = g.hosts.length;
  const D = DOCKER;
  const xs = g.hosts.map((_, i) => (i - (n - 1) / 2) * D.passo);
  const teto = D.base + D.alto;
  g.hosts.forEach((h, i) => {
    pos[h.id] = [xs[i], D.base, 0];
    // os processos dentro do container, em fila (o mesmo que vira Pod no k8s)
    const m = h.pods.length;
    h.pods.forEach((p, k) => { pos[p.id] = [xs[i] + (k - (m - 1) / 2) * 0.72, D.proc, 0.1]; });
    // as portas no teto: é por ali que o container atende (-p, EXPOSE)
    const q = h.portas.length;
    h.portas.forEach((p, k) => { pos[p.id] = [xs[i] + (k - (q - 1) / 2) * 0.55, D.porta, 0]; });
  });
  const xMin = (xs[0] ?? 0) - D.passo / 2, xMax = (xs[n - 1] ?? 0) + D.passo / 2;
  pos[MOTOR] = [(xMin + xMax) / 2, 0, 0];
  pos[CONTROL_PLANE] = pos[MOTOR];
  pos[GATEWAY] = [xMax + 1.8, D.base + 0.5, 1.4];
  const x0 = xMin - 0.3, x1 = xMax + 0.6;
  const zr = D.fundo / 2 + 0.55;
  pos[BRIDGE] = [(x0 + x1) / 2, D.rede, zr];
  for (const h of g.hosts) {
    const [x] = pos[h.id];
    rotas[fioDe(h.id)] = reamostrar(arredondar([[x, D.base + 0.12, D.fundo / 2], [x, D.base + 0.12, zr - 0.2], [x, D.rede, zr], [pos[BRIDGE][0], D.rede, zr]], 0.18));
  }
  const [gx, gy, gz] = pos[GATEWAY];
  rotas[fioDe(GATEWAY)] = reamostrar(arredondar([[gx, gy - 0.45, gz], [gx, D.rede, gz], [gx, D.rede, zr], [pos[BRIDGE][0], D.rede, zr]], 0.2));
  const xd = gx + 1.3;
  const largura = xd - x0;
  const cx = (x0 + xd) / 2;
  const dist = Math.max(10, largura * 1.05);
  return {
    lente: 'docker', pos, rotas, racks: 0, barramento: x1 - x0, motor: xMax - xMin + 0.4,
    camera: { pos: [cx + 1.0, dist * 0.55, dist * 0.88], alvo: [cx, teto * 0.55, 0.3] },
    plano: { alvo: [cx, 1.1, 0], meiaAltura: 1.6, meiaLargura: largura / 2 + 0.3 },
  };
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
