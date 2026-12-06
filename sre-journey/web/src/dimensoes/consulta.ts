// O que o jogador acabou de perguntar para a API. Cada kubectl que lê ou
// mexe num recurso vira uma "consulta", e o viewport responde do jeito que
// aquele recurso fica bom de ver:
//
//   kubectl get pods                → lista: todos os Pods chegam e se organizam
//   kubectl get deploy,svc          → lista com dois tipos
//   kubectl describe deployment web → família: o Deployment e todos os filhos
//   kubectl logs deploy/web         → família do web
//   kubectl get pods -A             → lista do cluster inteiro, por namespace
//
// Puro e determinístico (testado em consulta.test.ts).
import type { KubeObj } from '../world';
import { podsDoServico } from './modelo';

export type Recurso = 'Pod' | 'Deployment' | 'ReplicaSet' | 'Service' | 'Node' | 'Namespace';
export type Consulta = {
  verbo: string;            // get, describe, logs, scale, rollout, delete, edit, expose, top
  tipos: Recurso[];         // o que foi pedido (vazio: não deu para saber)
  nome?: string;            // um recurso específico
  ns?: string;              // -n / --namespace
  todos?: boolean;          // -A / --all-namespaces
  rotulo?: string;          // -l app=web
  cmd: string;              // o comando, para mostrar no título
};

const ALIAS: Record<string, Recurso | 'all'> = {
  po: 'Pod', pod: 'Pod', pods: 'Pod',
  deploy: 'Deployment', deployment: 'Deployment', deployments: 'Deployment', 'deployment.apps': 'Deployment', 'deployments.apps': 'Deployment',
  rs: 'ReplicaSet', replicaset: 'ReplicaSet', replicasets: 'ReplicaSet',
  svc: 'Service', service: 'Service', services: 'Service',
  no: 'Node', node: 'Node', nodes: 'Node',
  ns: 'Namespace', namespace: 'Namespace', namespaces: 'Namespace',
  all: 'all',
};
const VERBOS = new Set(['get', 'describe', 'logs', 'scale', 'rollout', 'delete', 'edit', 'expose', 'top', 'set', 'label', 'annotate', 'autoscale', 'port-forward', 'exec']);
// flags que levam valor (o valor não é o nome do recurso)
const COM_VALOR = new Set(['-n', '--namespace', '-l', '--selector', '-o', '--output', '-c', '--container', '--context', '--replicas', '--tail', '--since', '-f', '--filename', '--image', '--port', '--target-port', '--type', '--field-selector', '--sort-by', '-L', '--label-columns']);

function tipoDe(s: string): Recurso[] | null {
  const partes = s.toLowerCase().split(',');
  const out: Recurso[] = [];
  for (const p of partes) {
    const t = ALIAS[p];
    if (!t) return null;
    if (t === 'all') out.push('Pod', 'Service', 'Deployment', 'ReplicaSet');
    else out.push(t);
  }
  return [...new Set(out)];
}

/** Lê um comando do terminal. null se não for um kubectl que olha recurso. */
export function consultaDe(linha: string): Consulta | null {
  // só o primeiro comando de um pipe ou de uma sequência
  const cmd = linha.split(/\s*(?:\||&&|;)\s*/)[0].trim();
  const pal = cmd.split(/\s+/);
  if (pal[0] !== 'kubectl' && pal[0] !== 'k') return null;
  const c: Consulta = { verbo: '', tipos: [], cmd };
  const resto: string[] = [];
  for (let i = 1; i < pal.length; i++) {
    const p = pal[i];
    if (p === '-A' || p === '--all-namespaces') { c.todos = true; continue; }
    const [flag, igual] = p.split('=', 2);
    if (flag.startsWith('-')) {
      const valor = igual ?? (COM_VALOR.has(flag) ? pal[++i] : undefined);
      if (flag === '-n' || flag === '--namespace') c.ns = valor;
      if (flag === '-l' || flag === '--selector') c.rotulo = valor;
      continue;
    }
    resto.push(p);
  }
  if (!resto.length || !VERBOS.has(resto[0])) return null;
  c.verbo = resto[0];
  let args = resto.slice(1);
  if (c.verbo === 'rollout' || c.verbo === 'set') args = args.slice(1); // rollout status deploy/x, set image deploy/x
  if (!args.length) return c.verbo === 'get' || c.verbo === 'describe' ? null : null;
  // tipo/nome
  if (args[0].includes('/')) {
    const [t, n] = args[0].split('/', 2);
    const ts = tipoDe(t);
    if (!ts) return null;
    c.tipos = ts; c.nome = n || undefined;
    return c;
  }
  // logs e exec aceitam o nome do Pod direto
  if ((c.verbo === 'logs' || c.verbo === 'exec' || c.verbo === 'port-forward') && !tipoDe(args[0])) {
    c.tipos = ['Pod']; c.nome = args[0];
    return c;
  }
  const ts = tipoDe(args[0]);
  if (!ts) return null;
  c.tipos = ts;
  if (args[1] && ts.length === 1) c.nome = args[1];
  return c;
}

/** O namespace onde a consulta acontece (o do kubectl, se não disse -n). */
export const nsDa = (c: Consulta, atual: string) => c.ns ?? (atual || 'default');

const casaRotulo = (o: KubeObj, sel?: string) => {
  if (!sel) return true;
  return sel.split(',').every((par) => {
    const [k, v] = par.split('=');
    return v === undefined ? !!o.labels?.[k] : o.labels?.[k] === v;
  });
};

export type Resposta =
  | { modo: 'lista'; grupos: { ns: string; objs: KubeObj[] }[] }
  | { modo: 'familia'; ns: string; raiz: KubeObj; uids: Set<string> }
  | { modo: 'nada' };

/** O que a consulta encontra no cluster: os objetos e a forma de mostrar. */
export function respostaDe(c: Consulta, objs: KubeObj[], nsAtual: string): Resposta {
  const ns = nsDa(c, nsAtual);
  const global = (t: Recurso) => t === 'Node' || t === 'Namespace';
  if (c.nome && c.tipos.length === 1) {
    const raiz = objs.find((o) => o.kind === c.tipos[0] && o.name === c.nome && (global(o.kind as Recurso) || o.ns === ns));
    if (!raiz) return { modo: 'nada' };
    return { modo: 'familia', ns: raiz.ns ?? ns, raiz, uids: familiaDe(raiz, objs) };
  }
  const achados = objs.filter((o) => c.tipos.includes(o.kind as Recurso) && (global(o.kind as Recurso) || c.todos || o.ns === ns) && casaRotulo(o, c.rotulo)
    && !(o.kind === 'ReplicaSet' && o.desired === 0 && !c.tipos.every((t) => t === 'ReplicaSet')));
  if (!achados.length) return { modo: 'nada' };
  const porNs = new Map<string, KubeObj[]>();
  const ordem: Record<string, number> = { Deployment: 0, ReplicaSet: 1, Pod: 2, Service: 3, Node: 4, Namespace: 5 };
  for (const o of achados.sort((a, b) => (ordem[a.kind] ?? 9) - (ordem[b.kind] ?? 9) || a.name.localeCompare(b.name))) {
    const k = o.ns ?? '';
    porNs.set(k, [...(porNs.get(k) ?? []), o]);
  }
  return { modo: 'lista', grupos: [...porNs].map(([n, os]) => ({ ns: n, objs: os })) };
}

/**
 * A família de um objeto: ele, os filhos (por dono, em qualquer profundidade)
 * e o que se liga por rótulo. Deployment → ReplicaSets → Pods, e os Services
 * que acham esses Pods. Service → os Pods que ele acha e quem é dono deles.
 */
export function familiaDe(raiz: KubeObj, objs: KubeObj[]): Set<string> {
  const uids = new Set([raiz.uid]);
  const filhos = (uid: string) => objs.filter((o) => o.owner === uid);
  const fila = [raiz.uid];
  while (fila.length) for (const f of filhos(fila.shift()!)) if (!uids.has(f.uid)) { uids.add(f.uid); fila.push(f.uid); }
  const pods = objs.filter((o) => uids.has(o.uid) && o.kind === 'Pod');
  if (raiz.kind === 'Service') {
    for (const p of podsDoServico(raiz, objs)) {
      uids.add(p.uid);
      // sobe pelos donos: o ReplicaSet e o Deployment de cada Pod
      let dono = objs.find((o) => o.uid === p.owner);
      while (dono) { uids.add(dono.uid); const d = dono; dono = objs.find((o) => o.uid === d.owner); }
    }
  } else if (pods.length) {
    for (const s of objs.filter((o) => o.kind === 'Service' && o.ns === raiz.ns)) {
      if (podsDoServico(s, objs).some((p) => uids.has(p.uid))) uids.add(s.uid);
    }
  }
  return uids;
}

/** Uma frase do que apareceu, para o título do painel e para o Marcão. */
export function tituloDa(r: Resposta, c: Consulta): string {
  if (r.modo === 'nada') return `${c.cmd}: nada encontrado`;
  if (r.modo === 'familia') return `${r.raiz.kind} ${r.raiz.name} e a família (${r.uids.size} objetos)`;
  const n = r.grupos.reduce((t, g) => t + g.objs.length, 0);
  return `${n} ${n === 1 ? 'resultado' : 'resultados'}${r.grupos.length > 1 ? ` em ${r.grupos.length} namespaces` : ''}`;
}
