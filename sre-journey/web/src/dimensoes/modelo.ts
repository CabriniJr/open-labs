// As dimensões do viewport: o datacenter (as máquinas, em 3D), o cluster (o
// que a API do Kubernetes sabe) e o namespace (a árvore de objetos dele). Para
// onde o viewport vai é decidido pela API, igual ao seu kubectl: escolher o
// contexto entra no cluster, fixar o namespace entra no namespace.
//
// Tudo aqui é puro e determinístico (testado em modelo.test.ts): o desenho
// só lê o que sai daqui.
import type { KubeObj, KubeState } from '../world';

export type Dimensao =
  | { nivel: 'datacenter' }
  | { nivel: 'cluster' }
  | { nivel: 'namespace'; ns: string };

export const mesmaDimensao = (a: Dimensao, b: Dimensao) =>
  a.nivel === b.nivel && (a.nivel !== 'namespace' || a.ns === (b as { ns: string }).ns);

/** Para onde o kubectl do jogador aponta é para onde o viewport vai. */
export function dimensaoDaApi(k: KubeState | undefined): Dimensao {
  if (!k || !k.context) return { nivel: 'datacenter' };
  if (k.namespace) return { nivel: 'namespace', ns: k.namespace };
  return { nivel: 'cluster' };
}

/** O comando que leva a cada dimensão: o viewport ensina o caminho. */
export function comandoPara(d: Dimensao, contexto = 'sj'): string {
  if (d.nivel === 'datacenter') return 'kubectl config unset current-context';
  if (d.nivel === 'cluster') return `kubectl config use-context ${contexto}`;
  return `kubectl config set-context --current --namespace=${d.ns}`;
}

// ---------- saúde, como o Argo CD mostra ----------

export type Saude = 'healthy' | 'progressing' | 'degraded' | 'missing' | 'old' | 'terminating' | 'done';
const RUIM = new Set(['CrashLoopBackOff', 'Error', 'ImagePullBackOff', 'ErrImagePull', 'OOMKilled', 'Failed', 'CreateContainerError', 'InvalidImageName']);
const GRAVIDADE: Saude[] = ['degraded', 'missing', 'progressing', 'terminating', 'healthy', 'done', 'old'];

export function saudeDe(o: KubeObj, todos: KubeObj[] = []): Saude {
  switch (o.kind) {
    case 'Pod':
      if (o.status === 'Terminating') return 'terminating';
      if (RUIM.has(o.status)) return 'degraded';
      if (o.status === 'Completed' || o.status === 'Succeeded') return 'done';
      return o.status === 'Running' && o.ready >= o.desired ? 'healthy' : 'progressing';
    case 'Deployment':
    case 'ReplicaSet':
      return o.status === 'Old' ? 'old' : o.status === 'Degraded' ? 'degraded' : o.status === 'Healthy' ? 'healthy' : 'progressing';
    case 'Service':
      // Service sem Pod que case com o seletor não tem para onde mandar: Missing
      if (!o.selector || !Object.keys(o.selector).length) return 'healthy';
      return podsDoServico(o, todos).length ? 'healthy' : 'missing';
    case 'Node':
      return o.status === 'Ready' ? 'healthy' : 'degraded';
    case 'Namespace':
      return pior(todos.filter((x) => x.ns === o.name && x.kind !== 'Service').map((x) => saudeDe(x, todos)));
  }
  return 'healthy';
}

export function pior(s: Saude[]): Saude {
  for (const g of GRAVIDADE) if (s.includes(g)) return g;
  return 'healthy';
}

const casa = (labels: Record<string, string> | undefined, sel: Record<string, string>) =>
  Object.entries(sel).every(([k, v]) => labels?.[k] === v);

export function podsDoServico(svc: KubeObj, todos: KubeObj[]): KubeObj[] {
  if (!svc.selector || !Object.keys(svc.selector).length) return [];
  return todos.filter((p) => p.kind === 'Pod' && p.ns === svc.ns && p.status !== 'Terminating' && casa(p.labels, svc.selector!));
}

// ---------- a árvore do namespace (Deployment → ReplicaSet → Pod) ----------

export const CARD = { w: 196, h: 60 };
export const COL = 60; // espaço entre colunas, onde correm as linhas
export const LINHA = 16; // espaço entre cartões na coluna
export const MARGEM = 28;

export type Cartao = { id: string; obj: KubeObj; col: number; x: number; y: number; saude: Saude };
export type Aresta = { id: string; de: string; para: string; tipo: 'dono' | 'seletor' };
export type Arvore = { cartoes: Cartao[]; arestas: Aresta[]; w: number; h: number; vazio: boolean };

const xCol = (c: number) => MARGEM + c * (CARD.w + COL);
const porNome = (a: KubeObj, b: KubeObj) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true });

/**
 * Colunas: 0 o namespace; 1 os Deployments; 2 os ReplicaSets (e os
 * Services, embaixo, alinhados com eles); 3 os Pods. Cada folha ganha uma
 * linha; o pai fica no meio dos filhos. Ids são os uids da API: a mesma coisa
 * é o mesmo cartão enquanto existir.
 */
export function arvoreDe(objs: KubeObj[], ns: string): Arvore {
  const doNs = objs.filter((o) => o.ns === ns);
  const nsObj = objs.find((o) => o.kind === 'Namespace' && o.name === ns) ?? { kind: 'Namespace', name: ns, uid: `ns:${ns}`, status: 'Active', ready: 0, desired: 0, created: 0 };
  const filhos = new Map<string, KubeObj[]>();
  for (const o of doNs) if (o.owner) filhos.set(o.owner, [...(filhos.get(o.owner) ?? []), o]);
  const uids = new Set(doNs.map((o) => o.uid));
  const de = (kind: string) => doNs.filter((o) => o.kind === kind).sort(porNome);
  const orfao = (o: KubeObj) => !o.owner || !uids.has(o.owner);

  const cartoes: Cartao[] = [];
  const arestas: Aresta[] = [];
  let linha = 0;
  const yLinha = () => MARGEM + linha++ * (CARD.h + LINHA);
  const por = (o: KubeObj, col: number, y: number) => {
    cartoes.push({ id: o.uid, obj: o, col, x: xCol(col), y, saude: saudeDe(o, objs) });
    return y;
  };
  const liga = (a: string, b: string, tipo: Aresta['tipo'] = 'dono') => arestas.push({ id: `${tipo}:${a}>${b}`, de: a, para: b, tipo });

  const pods = (dono: KubeObj) => (filhos.get(dono.uid) ?? []).filter((x) => x.kind === 'Pod').sort(porNome);
  const rsDe = (d: KubeObj) => (filhos.get(d.uid) ?? []).filter((x) => x.kind === 'ReplicaSet')
    .sort((a, b) => Number(b.revision ?? 0) - Number(a.revision ?? 0) || porNome(a, b));
  const comFilhos = (o: KubeObj, col: number, sub: () => number[]) => {
    const ys = sub();
    if (!ys.length) return por(o, col, yLinha());
    return por(o, col, (Math.min(...ys) + Math.max(...ys)) / 2);
  };
  const ramoRS = (rs: KubeObj) => comFilhos(rs, 2, () => pods(rs).map((p) => { liga(rs.uid, p.uid); return por(p, 3, yLinha()); }));

  const raiz: number[] = [];
  for (const d of de('Deployment')) {
    raiz.push(comFilhos(d, 1, () => rsDe(d).map((rs) => { liga(d.uid, rs.uid); return ramoRS(rs); })));
    liga(nsObj.uid, d.uid);
  }
  for (const rs of de('ReplicaSet').filter(orfao)) { raiz.push(ramoRS(rs)); liga(nsObj.uid, rs.uid); }
  for (const p of de('Pod').filter(orfao)) { raiz.push(por(p, 3, yLinha())); liga(nsObj.uid, p.uid); }
  for (const s of de('Service')) {
    raiz.push(por(s, 2, yLinha()));
    liga(nsObj.uid, s.uid);
    for (const p of podsDoServico(s, objs)) liga(s.uid, p.uid, 'seletor');
  }
  const vazio = raiz.length === 0;
  por(nsObj, 0, vazio ? MARGEM : (Math.min(...raiz) + Math.max(...raiz)) / 2);
  if (vazio) linha = 1;
  return { cartoes, arestas, w: xCol(4) - COL + MARGEM, h: MARGEM * 2 + linha * (CARD.h + LINHA) - LINHA, vazio };
}

// ---------- o cluster: control plane, namespaces e nós ----------

export const VISTA = 1.68; // proporção do viewport (largura / altura)
export const TILE = { w: 300, h: Math.round(300 / VISTA), gap: 30, cab: 30 };
export const SISTEMA = new Set(['kube-system', 'kube-public', 'kube-node-lease']);

export type Retangulo = { x: number; y: number; w: number; h: number };
export type Tile = Retangulo & { ns: string; sistema: boolean; saude: Saude; arvore: Arvore; k: number; interior: Retangulo; contagem: Record<string, number> };
export type Mundo = { tiles: Tile[]; nos: { obj: KubeObj; x: number; y: number; w: number; pods: number }[]; plano: Retangulo; w: number; h: number; ySistema: number };

/** Os namespaces seus primeiro, depois o default, depois os do sistema. */
export function ordemDosNamespaces(objs: KubeObj[]): string[] {
  const nomes = objs.filter((o) => o.kind === 'Namespace').map((o) => o.name);
  const peso = (n: string) => (SISTEMA.has(n) ? 2 : n === 'default' ? 1 : 0);
  return nomes.sort((a, b) => peso(a) - peso(b) || a.localeCompare(b));
}

/** Namespace "seu": não é do sistema, e o default só conta se você pôs algo nele. */
export function ehSeu(ns: string, objs: KubeObj[]): boolean {
  if (SISTEMA.has(ns)) return false;
  return ns !== 'default' || objs.some((o) => o.ns === ns && (o.kind === 'Deployment' || o.kind === 'Pod'));
}

const LARGURA = 3 * TILE.w + 2 * TILE.gap;
const GRANDE = { w: (LARGURA - TILE.gap) / 2, h: Math.round((LARGURA - TILE.gap) / 2 / VISTA) };
const PEQUENO = { w: (LARGURA - 3 * TILE.gap) / 4, h: Math.round((LARGURA - 3 * TILE.gap) / 4 / VISTA) };

/**
 * O cluster visto de cima: o control plane no alto, os seus namespaces em
 * quadros grandes (é neles que você trabalha), o default e os do sistema numa
 * fileira menor embaixo, e os nós no chão.
 */
export function mundoDe(objs: KubeObj[]): Mundo {
  const nss = ordemDosNamespaces(objs);
  const seus = nss.filter((n) => ehSeu(n, objs)), resto = nss.filter((n) => !ehSeu(n, objs));
  const plano = { x: 0, y: 0, w: LARGURA, h: 64 };
  const tiles: Tile[] = [];
  const tile = (ns: string, x: number, y: number, w: number, h: number) => {
    const arvore = arvoreDe(objs, ns);
    // o interior é a árvore inteira, encolhida para caber: entrar no namespace é dar zoom nela
    const cab = w < TILE.w ? 26 : TILE.cab;
    const area = { x: x + 8, y: y + cab, w: w - 16, h: h - cab - 8 };
    const k = Math.min(area.w / arvore.w, area.h / arvore.h);
    const interior = { x: area.x + (area.w - arvore.w * k) / 2, y: area.y + (area.h - arvore.h * k) / 2, w: arvore.w * k, h: arvore.h * k };
    const contagem: Record<string, number> = {};
    for (const o of objs) if (o.ns === ns) contagem[o.kind] = (contagem[o.kind] ?? 0) + 1;
    const nsObj = objs.find((o) => o.kind === 'Namespace' && o.name === ns)!;
    tiles.push({ x, y, w, h, ns, sistema: !ehSeu(ns, objs), saude: saudeDe(nsObj, objs), arvore, k, interior, contagem });
  };
  let y = plano.h + 44;
  seus.forEach((ns, i) => {
    const naLinha = Math.min(2, seus.length - (i - (i % 2)));
    const x0 = (LARGURA - naLinha * GRANDE.w - (naLinha - 1) * TILE.gap) / 2;
    tile(ns, x0 + (i % 2) * (GRANDE.w + TILE.gap), y + Math.floor(i / 2) * (GRANDE.h + TILE.gap), GRANDE.w, GRANDE.h);
  });
  if (seus.length) y += Math.ceil(seus.length / 2) * (GRANDE.h + TILE.gap) + 14;
  const ySistema = resto.length ? y : -1;
  resto.forEach((ns, i) => tile(ns, (i % 4) * (PEQUENO.w + TILE.gap), y + Math.floor(i / 4) * (PEQUENO.h + TILE.gap), PEQUENO.w, PEQUENO.h));
  if (resto.length) y += Math.ceil(resto.length / 4) * (PEQUENO.h + TILE.gap);
  const yNos = y + 14;
  const nodes = objs.filter((o) => o.kind === 'Node');
  const wNo = Math.min(260, (plano.w - (nodes.length - 1) * 20) / Math.max(1, nodes.length));
  const nos = nodes.map((obj, i) => ({ obj, x: i * (wNo + 20), y: yNos, w: wNo, pods: objs.filter((p) => p.kind === 'Pod' && p.node === obj.name).length }));
  return { tiles, nos, plano, w: plano.w, h: yNos + 60, ySistema };
}

/** O retângulo da câmera para cada dimensão, já na proporção do viewport. */
export function cameraPara(m: Mundo, d: Dimensao, aspecto = VISTA): Retangulo {
  // em cima fica a trilha (breadcrumb); embaixo, o letreiro e a legenda
  let r: Retangulo = { x: -40, y: -64, w: m.w + 80, h: m.h + 64 + 70 };
  if (d.nivel === 'namespace') {
    const t = m.tiles.find((x) => x.ns === d.ns);
    if (t) {
      const p = 6 * t.k;
      r = { x: t.interior.x - p, y: t.interior.y - p, w: t.interior.w + 2 * p, h: t.interior.h + 2 * p };
      // namespace quase vazio: não deixa um cartão sozinho ocupar a tela inteira
      const min = 3 * (CARD.w + COL) * t.k;
      if (r.w < min) r = { ...r, x: r.x - (min - r.w) / 2, w: min };
    }
  }
  return encaixar(r, aspecto);
}

export function encaixar(r: Retangulo, aspecto: number): Retangulo {
  if (r.w / r.h > aspecto) { const h = r.w / aspecto; return { ...r, y: r.y - (h - r.h) / 2, h }; }
  const w = r.h * aspecto;
  return { ...r, x: r.x - (w - r.w) / 2, w };
}

// ---------- o voo da câmera entre dimensões ----------

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const contem = (a: Retangulo, b: Retangulo) =>
  b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h + 1;

/**
 * Quanto a câmera precisa subir no meio do caminho para enxergar a origem e o
 * destino juntos. Mergulhar (ou voltar) não sobe: um enquadramento contém o outro.
 */
export function subidaDoVoo(a: Retangulo, b: Retangulo): number {
  if (contem(a, b) || contem(b, a)) return 0;
  const d = Math.hypot(b.x + b.w / 2 - (a.x + a.w / 2), b.y + b.h / 2 - (a.y + a.h / 2));
  return Math.max(0, 1.25 * (d + (a.w + b.w) / 2) - Math.sqrt(a.w * b.w));
}

/** Duração do voo: perto é rápido; trocar de namespace (subir e descer) demora mais. */
export function duracaoDoVoo(a: Retangulo, b: Retangulo): number {
  const zoom = Math.abs(Math.log(b.w / a.w));
  return Math.round(Math.min(1500, 650 + zoom * 220 + (subidaDoVoo(a, b) / Math.max(a.w, b.w)) * 450));
}

/**
 * A câmera no instante t (0 → 1) do voo de a até b. O zoom é geométrico (cada
 * fatia do tempo aproxima a mesma proporção, que é o que o olho lê como
 * velocidade constante) e, se os dois retângulos ficam longe um do outro,
 * a câmera sobe no meio para mostrar o caminho, como um mapa.
 */
export function vooEntre(a: Retangulo, b: Retangulo, t: number): Retangulo {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const e = suave(t);
  const w = a.w * (b.w / a.w) ** e + subidaDoVoo(a, b) * Math.sin(Math.PI * e);
  const r = a.h / a.w + (b.h / b.w - a.h / a.w) * e;
  const cx = a.x + a.w / 2 + (b.x + b.w / 2 - (a.x + a.w / 2)) * e;
  const cy = a.y + a.h / 2 + (b.y + b.h / 2 - (a.y + a.h / 2)) * e;
  return { x: cx - w / 2, y: cy - (w * r) / 2, w, h: w * r };
}

/** A câmera bem de longe, centrada no mesmo ponto: de onde ela desce ao entrar no cluster. */
export function deLonge(r: Retangulo, k = 2.6): Retangulo {
  return { x: r.x + r.w / 2 - (r.w * k) / 2, y: r.y + r.h / 2 - (r.h * k) / 2, w: r.w * k, h: r.h * k };
}
