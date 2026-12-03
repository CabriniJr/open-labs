// A lente Planos do namespace: a stack em três andares. Em cima os Services
// (o endereço estável), no meio os Pods (onde o código roda), embaixo os
// Nodes (as máquinas). Arestas verticais ligam os andares (seletor do
// Service, Pod no seu Node); as horizontais são o tráfego de verdade, que
// sobe no Service de quem é chamado e desce no Pod que atendeu.
// Tudo aqui é puro: o desenho e a animação ficam no PlanosView.
import type { KubeHop, KubeObj } from '../world';

export type P = [number, number];
export const ALTURA = { nos: 0, pods: 210, servicos: 420 } as const;
export type Andar = keyof typeof ALTURA;
export const COLUNA = 250;
export const FUNDO = 320;
const MARGEM = 60;

/** oblíqua: x anda para a direita, y (profundidade) sobe em diagonal, z é altura */
export const projeta = (x: number, y: number, z: number): P => [x + y * 0.62, y * 0.36 - z];

const casa = (labels: Record<string, string> | undefined, sel: Record<string, string>) =>
  Object.entries(sel).every(([k, v]) => labels?.[k] === v);

/** de que app (Deployment, ou o próprio objeto) é este Pod */
export function appDoPod(p: KubeObj, todos: KubeObj[]): string {
  const rs = todos.find((o) => o.uid === p.owner);
  if (!rs) return p.name;
  if (rs.kind !== 'ReplicaSet') return rs.name;
  return todos.find((o) => o.uid === rs.owner)?.name ?? rs.name;
}

/** o Pod web-7944bd8dd6-s8qx2 sem o hash: "web" e o sufixo "s8qx2" */
export function nomeCurto(pod: string, app: string): string {
  return pod.startsWith(app + '-') ? pod.slice(pod.lastIndexOf('-') + 1) : pod;
}

export type Aresta = { de: string; para: string };

/** ordem das colunas: quem só chama vem antes de quem é chamado */
export function ordemDasApps(apps: string[], arestas: Aresta[]): string[] {
  const prof = new Map(apps.map((a) => [a, 0]));
  for (let i = 0; i < apps.length; i++) {
    let mudou = false;
    for (const e of arestas) {
      if (e.de === e.para || !prof.has(e.de) || !prof.has(e.para)) continue;
      const d = prof.get(e.de)! + 1;
      if (d > prof.get(e.para)!) { prof.set(e.para, d); mudou = true; }
    }
    if (!mudou) break;
  }
  return [...apps].sort((a, b) => prof.get(a)! - prof.get(b)! || a.localeCompare(b));
}

export type NoP = { obj: KubeObj; p: P };
export type PodP = NoP & { app: string; no?: NoP };
export type SvcP = NoP & { app?: string; pods: string[] };
export type Planos = {
  ns: string; w: number;
  andares: { andar: Andar; quad: P[] }[];
  servicos: SvcP[]; pods: PodP[]; nos: NoP[];
  fora: P; // de onde vem quem não é Pod do namespace
  caixa: { x: number; y: number; w: number; h: number };
};

export function planosDe(objs: KubeObj[], ns: string, arestas: Aresta[]): Planos {
  const podsNs = objs.filter((o) => o.kind === 'Pod' && o.ns === ns && o.status !== 'Completed' && o.status !== 'Succeeded');
  const svcsNs = objs.filter((o) => o.kind === 'Service' && o.ns === ns);
  const appDe = new Map(podsNs.map((p) => [p.name, appDoPod(p, objs)]));
  // a app de um Service é a dos Pods que ele seleciona (ou o nome dele)
  const appDoSvc = (s: KubeObj) => {
    const sel = s.selector && Object.keys(s.selector).length ? s.selector : null;
    const p = sel ? podsNs.find((x) => casa(x.labels, sel)) : undefined;
    return p ? appDe.get(p.name)! : s.name;
  };
  const apps = [...new Set([...podsNs.map((p) => appDe.get(p.name)!), ...svcsNs.map(appDoSvc)])];
  const ordem = ordemDasApps(apps, arestas);
  const xDe = (app: string) => MARGEM + ordem.indexOf(app) * COLUNA;
  const w = MARGEM * 2 + Math.max(1, ordem.length - 1) * COLUNA;

  const nodes = objs.filter((o) => o.kind === 'Node');
  const nos: NoP[] = nodes.map((n, i) => ({ obj: n, p: projeta(nodes.length === 1 ? w / 2 : MARGEM + (i * (w - MARGEM * 2)) / (nodes.length - 1), FUNDO / 2, ALTURA.nos) }));

  const pods: PodP[] = [];
  for (const app of ordem) {
    const meus = podsNs.filter((p) => appDe.get(p.name) === app).sort((a, b) => a.name.localeCompare(b.name));
    const passo = Math.min(110, (FUNDO - 80) / Math.max(1, meus.length - 1));
    meus.forEach((p, i) => {
      const y = FUNDO / 2 + (i - (meus.length - 1) / 2) * passo;
      pods.push({ obj: p, app, p: projeta(xDe(app), y, ALTURA.pods), no: nos.find((n) => n.obj.name === p.node) });
    });
  }
  const servicos: SvcP[] = svcsNs.map((s) => {
    const app = appDoSvc(s);
    const sel = s.selector && Object.keys(s.selector).length ? s.selector : null;
    return { obj: s, app, p: projeta(xDe(app), FUNDO / 2, ALTURA.servicos), pods: sel ? podsNs.filter((p) => p.status !== 'Terminating' && casa(p.labels, sel)).map((p) => p.name) : [] };
  });

  const x0 = -40, x1 = w + 40;
  const quad = (z: number): P[] => [projeta(x0, 0, z), projeta(x1, 0, z), projeta(x1, FUNDO, z), projeta(x0, FUNDO, z)];
  const andares = (['nos', 'pods', 'servicos'] as Andar[]).map((andar) => ({ andar, quad: quad(ALTURA[andar]) }));
  const todos = andares.flatMap((a) => a.quad);
  const xs = todos.map((p) => p[0]), ys = todos.map((p) => p[1]);
  const fora = projeta(x0 - 270, FUNDO / 2, ALTURA.servicos + 40);
  const caixa = { x: Math.min(...xs, fora[0], projeta(x0, FUNDO / 2, 0)[0] - 170) - 90, y: Math.min(...ys) - 70, w: 0, h: 0 };
  caixa.w = Math.max(...xs) + 90 - caixa.x;
  caixa.h = Math.max(...ys) + 60 - caixa.y;
  return { ns, w, andares, servicos, pods, nos, fora, caixa };
}

// ---------- tráfego ----------

/** o Service por onde passa quem chama este Pod */
export function servicoDe(m: Planos, pod: string): SvcP | undefined {
  return m.servicos.find((s) => s.pods.includes(pod));
}

const curva = (a: P, b: P) => {
  const dy = Math.max(40, Math.abs(b[1] - a[1]) * 0.45);
  const sobe = b[1] < a[1];
  return `C${a[0]} ${a[1] + (sobe ? -dy : dy)} ${b[0]} ${b[1] + (sobe ? dy : -dy)} ${b[0]} ${b[1]}`;
};

/** o caminho do pedido: Pod de origem → Service do destino → Pod que atendeu */
export function rotaDe(m: Planos, h: KubeHop): string | null {
  const para = m.pods.find((p) => p.obj.name === h.para);
  if (!para) return null;
  const de = m.pods.find((p) => p.obj.name === h.de)?.p ?? m.fora;
  const svc = servicoDe(m, h.para);
  if (!svc) return `M${de[0]} ${de[1]} ${curva(de, para.p)}`;
  return `M${de[0]} ${de[1]} ${curva(de, svc.p)} ${curva(svc.p, para.p)}`;
}

/** junta hops que são o mesmo pedido descendo a stack (logados no mesmo instante) */
export function pedidosDe(hops: KubeHop[], appDe: (pod?: string) => string | undefined, ordem: string[], janela = 120): KubeHop[][] {
  const ord = [...hops].sort((a, b) => a.t - b.t);
  const grupos: KubeHop[][] = [];
  for (const h of ord) {
    const g = grupos[grupos.length - 1];
    if (g && h.t - g[0].t <= janela && !g.some((x) => x.para === h.para)) g.push(h);
    else grupos.push([h]);
  }
  const prof = (h: KubeHop) => ordem.indexOf(appDe(h.para) ?? '');
  return grupos.map((g) => g.sort((a, b) => prof(a) - prof(b)));
}

export type Medida = { rps: number; erros: number; ms: number; n: number };

/** RED por app chamada: taxa, fração de erro, mediana do tempo */
export function medidas(hops: KubeHop[], appDe: (pod?: string) => string | undefined, janelaS: number): Map<string, Medida> {
  const por = new Map<string, KubeHop[]>();
  for (const h of hops) {
    const a = appDe(h.para);
    if (a) por.set(a, [...(por.get(a) ?? []), h]);
  }
  const out = new Map<string, Medida>();
  for (const [a, hs] of por) {
    const ms = hs.map((h) => h.ms ?? 0).sort((x, y) => x - y);
    out.set(a, { n: hs.length, rps: hs.length / janelaS, erros: hs.filter((h) => h.status >= 500).length / hs.length, ms: ms[Math.floor(ms.length / 2)] });
  }
  return out;
}

export type Tom = 'pedido' | 'ok' | 'lento' | 'erro' | 'cliente';
export const LENTO_MS = 300;
export function tomDa(h: KubeHop): Tom {
  if (h.status >= 500) return 'erro';
  if (h.status >= 400) return 'cliente';
  return (h.ms ?? 0) > LENTO_MS ? 'lento' : 'ok';
}

/** a lente está liberada? '' na fase = desde o começo; senão, quando o objetivo cair */
export function lenteLivre(nome: string, lentes: Record<string, string> | undefined, feitos: Set<string>): boolean {
  if (nome === 'arvore') return true;
  const obj = lentes?.[nome];
  return obj !== undefined && (obj === '' || feitos.has(obj));
}
