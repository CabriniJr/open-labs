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
export type Mundo = { tiles: Tile[]; nos: { obj: KubeObj; x: number; y: number; w: number; pods: number }[]; plano: Retangulo; w: number; h: number };

/** Os namespaces seus primeiro, depois o default, depois os do sistema. */
export function ordemDosNamespaces(objs: KubeObj[]): string[] {
  const nomes = objs.filter((o) => o.kind === 'Namespace').map((o) => o.name);
  const peso = (n: string) => (SISTEMA.has(n) ? 2 : n === 'default' ? 1 : 0);
  return nomes.sort((a, b) => peso(a) - peso(b) || a.localeCompare(b));
}

export function mundoDe(objs: KubeObj[]): Mundo {
  const nss = ordemDosNamespaces(objs);
  const cols = Math.min(3, Math.max(1, nss.length));
  const plano = { x: 0, y: 0, w: cols * TILE.w + (cols - 1) * TILE.gap, h: 64 };
  const y0 = plano.h + 44;
  const tiles: Tile[] = nss.map((ns, i) => {
    const x = (i % cols) * (TILE.w + TILE.gap), y = y0 + Math.floor(i / cols) * (TILE.h + TILE.gap);
    const arvore = arvoreDe(objs, ns);
    // o interior é a árvore inteira, encolhida para caber: entrar no namespace é dar zoom nela
    const area = { x: x + 8, y: y + TILE.cab, w: TILE.w - 16, h: TILE.h - TILE.cab - 8 };
    const k = Math.min(area.w / arvore.w, area.h / arvore.h);
    const interior = { x: area.x + (area.w - arvore.w * k) / 2, y: area.y + (area.h - arvore.h * k) / 2, w: arvore.w * k, h: arvore.h * k };
    const contagem: Record<string, number> = {};
    for (const o of objs) if (o.ns === ns) contagem[o.kind] = (contagem[o.kind] ?? 0) + 1;
    const nsObj = objs.find((o) => o.kind === 'Namespace' && o.name === ns)!;
    return { x, y, w: TILE.w, h: TILE.h, ns, sistema: SISTEMA.has(ns), saude: saudeDe(nsObj, objs), arvore, k, interior, contagem };
  });
  const linhas = Math.ceil(nss.length / cols) || 1;
  const yNos = y0 + linhas * (TILE.h + TILE.gap) + 14;
  const nodes = objs.filter((o) => o.kind === 'Node');
  const wNo = Math.min(260, (plano.w - (nodes.length - 1) * 20) / Math.max(1, nodes.length));
  const nos = nodes.map((obj, i) => ({ obj, x: i * (wNo + 20), y: yNos, w: wNo, pods: objs.filter((p) => p.kind === 'Pod' && p.node === obj.name).length }));
  return { tiles, nos, plano, w: plano.w, h: yNos + 60 };
}

/** O retângulo da câmera para cada dimensão, já na proporção do viewport. */
export function cameraPara(m: Mundo, d: Dimensao, aspecto = VISTA): Retangulo {
  // em cima fica a trilha (breadcrumb); embaixo, o letreiro e a legenda
  let r: Retangulo = { x: -40, y: -64, w: m.w + 80, h: m.h + 64 + 70 };
  if (d.nivel === 'namespace') {
    const t = m.tiles.find((x) => x.ns === d.ns);
    if (t) { const p = 6 * t.k; r = { x: t.interior.x - p, y: t.interior.y - p, w: t.interior.w + 2 * p, h: t.interior.h + 2 * p }; }
  }
  return encaixar(r, aspecto);
}

export function encaixar(r: Retangulo, aspecto: number): Retangulo {
  if (r.w / r.h > aspecto) { const h = r.w / aspecto; return { ...r, y: r.y - (h - r.h) / 2, h }; }
  const w = r.h * aspecto;
  return { ...r, x: r.x - (w - r.w) / 2, w };
}
