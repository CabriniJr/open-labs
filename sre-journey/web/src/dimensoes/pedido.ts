// O kubectl é um cliente HTTP: cada comando vira um pedido para o
// kube-apiserver. Aqui o comando digitado vira o pedido que ele faz de verdade
// (método e caminho da API), para o viewport desenhar a viagem:
//
//   kubectl get pods                 → GET    /api/v1/namespaces/loja/pods
//   kubectl scale deploy/api --replicas=3
//                                    → PATCH  /apis/apps/v1/namespaces/loja/deployments/api/scale
//   kubectl apply -f app.yaml        → PATCH  (server-side apply) dos objetos do arquivo
//   kubectl config use-context sj    → nenhum: só mexe no kubeconfig, a API nem fica sabendo
//
// Escrita passa pelo apiserver e é gravada no etcd; leitura volta com a
// resposta. Puro e determinístico (pedido.test.ts).

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Pedido = {
  metodo: Metodo;
  caminho: string;   // o caminho da API (ou uma descrição, quando é um arquivo)
  escreve: boolean;  // grava no etcd (o cluster vai correr atrás)
  verbo: string;     // o verbo do kubectl
  observa?: boolean; // -w / rollout status / wait: a conexão fica aberta (watch)
};

type Rec = { plural: string; grupo: string; global?: boolean };
const CORE = '';
const REC: Record<string, Rec> = {};
const def = (nomes: string[], r: Rec) => nomes.forEach((n) => (REC[n] = r));
def(['po', 'pod', 'pods'], { plural: 'pods', grupo: CORE });
def(['svc', 'service', 'services'], { plural: 'services', grupo: CORE });
def(['cm', 'configmap', 'configmaps'], { plural: 'configmaps', grupo: CORE });
def(['secret', 'secrets'], { plural: 'secrets', grupo: CORE });
def(['ev', 'event', 'events'], { plural: 'events', grupo: CORE });
def(['ep', 'endpoints'], { plural: 'endpoints', grupo: CORE });
def(['pvc', 'persistentvolumeclaim', 'persistentvolumeclaims'], { plural: 'persistentvolumeclaims', grupo: CORE });
def(['sa', 'serviceaccount', 'serviceaccounts'], { plural: 'serviceaccounts', grupo: CORE });
def(['ns', 'namespace', 'namespaces'], { plural: 'namespaces', grupo: CORE, global: true });
def(['no', 'node', 'nodes'], { plural: 'nodes', grupo: CORE, global: true });
def(['pv', 'persistentvolume', 'persistentvolumes'], { plural: 'persistentvolumes', grupo: CORE, global: true });
def(['deploy', 'deployment', 'deployments', 'deployment.apps', 'deployments.apps'], { plural: 'deployments', grupo: 'apps/v1' });
def(['rs', 'replicaset', 'replicasets'], { plural: 'replicasets', grupo: 'apps/v1' });
def(['sts', 'statefulset', 'statefulsets'], { plural: 'statefulsets', grupo: 'apps/v1' });
def(['ds', 'daemonset', 'daemonsets'], { plural: 'daemonsets', grupo: 'apps/v1' });
def(['job', 'jobs'], { plural: 'jobs', grupo: 'batch/v1' });
def(['cj', 'cronjob', 'cronjobs'], { plural: 'cronjobs', grupo: 'batch/v1' });
def(['ing', 'ingress', 'ingresses'], { plural: 'ingresses', grupo: 'networking.k8s.io/v1' });
def(['app', 'apps', 'application', 'applications'], { plural: 'applications', grupo: 'argoproj.io/v1alpha1' });
def(['hpa', 'horizontalpodautoscaler', 'horizontalpodautoscalers'], { plural: 'horizontalpodautoscalers', grupo: 'autoscaling/v2' });

/** O caminho da API de um recurso: /api/v1/... (core) ou /apis/grupo/versão/... */
export function caminhoDe(r: Rec, ns: string | null, nome?: string, sub?: string): string {
  const base = r.grupo === CORE ? '/api/v1' : `/apis/${r.grupo}`;
  const onde = r.global || ns === null ? '' : `/namespaces/${ns}`;
  return `${base}${onde}/${r.plural}${nome ? `/${nome}` : ''}${sub ? `/${sub}` : ''}`;
}

// verbos que gravam no cluster, e com que método
const ESCRITA: Record<string, Metodo> = {
  apply: 'PATCH', create: 'POST', delete: 'DELETE', scale: 'PATCH', patch: 'PATCH', edit: 'PUT', replace: 'PUT',
  label: 'PATCH', annotate: 'PATCH', expose: 'POST', run: 'POST', set: 'PATCH', cordon: 'PATCH', uncordon: 'PATCH',
  drain: 'POST', taint: 'PATCH', autoscale: 'POST',
};
const LEITURA = new Set(['get', 'describe', 'logs', 'top', 'wait', 'explain', 'api-resources', 'api-versions', 'cluster-info', 'version', 'events', 'diff']);

/** Os kubectl de uma linha de comando (cd x && kubectl ... | grep ...). */
function trechos(linha: string): string[][] {
  return linha.split(/&&|\|\||;|\|/).map((s) => s.trim().split(/\s+/)).filter((t) => t[0] === 'kubectl' || (t[0] === 'timeout' && t.includes('kubectl')))
    .map((t) => t.slice(t.indexOf('kubectl') + 1));
}

/** Os pedidos que a linha faz à API (no máximo dois por linha), no namespace atual. */
export function pedidosDe(linha: string, nsAtual = 'default'): Pedido[] {
  return trechos(linha).map((t) => pedidoDe(t, nsAtual)).filter((p): p is Pedido => !!p).slice(0, 2);
}

function pedidoDe(args: string[], nsAtual: string): Pedido | null {
  // tira as opções globais e guarda o que interessa
  let ns: string | null = nsAtual, todos = false, observa = false, arquivo = '';
  const pos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const val = (n: string) => (a.startsWith(n + '=') ? a.slice(n.length + 1) : a === n ? args[++i] ?? '' : null);
    let v: string | null;
    if ((v = val('-n') ?? val('--namespace')) !== null) { ns = v; continue; }
    if (a === '-A' || a === '--all-namespaces') { todos = true; continue; }
    if (a === '-w' || a === '--watch' || a === '-f' && pos[0] === 'logs' || a === '--follow') { observa = true; continue; }
    if ((v = val('-f') ?? val('--filename')) !== null) { arquivo = v; continue; }
    if ((v = val('--context') ?? val('-l') ?? val('--selector') ?? val('-o') ?? val('--output') ?? val('-c') ?? val('--container')
      ?? val('--tail') ?? val('--since') ?? val('--replicas') ?? val('--image') ?? val('--sort-by') ?? val('--field-selector') ?? val('--timeout')
      ?? val('--port') ?? val('--for')) !== null) continue;
    if (a.startsWith('-')) continue;
    pos.push(a);
  }
  if (todos) ns = null;
  const verbo = pos[0];
  if (!verbo) return null;
  // kubectl config: só o arquivo local, nenhum pedido
  if (verbo === 'config' || verbo === 'completion' || verbo === 'plugin') return null;

  // recurso: "deploy/api", "deploy api", "pods"
  const alvo = (i: number): { r: Rec; nome?: string } | null => {
    const s = pos[i];
    if (!s) return null;
    const [tipo, nome] = s.includes('/') ? s.split('/', 2) : [s, pos[i + 1]];
    const r = REC[tipo.split(',')[0].toLowerCase()];
    return r ? { r, nome } : null;
  };

  if (verbo === 'logs') {
    const a = alvo(1);
    const nome = a?.nome ?? (a ? undefined : pos[1]);
    const r = a && a.r.plural !== 'pods' ? a.r : REC.pods;
    return { metodo: 'GET', verbo, observa, escreve: false, caminho: caminhoDe(r, ns, nome, r.plural === 'pods' ? 'log' : undefined) };
  }
  if (verbo === 'rollout') {
    const sub = pos[1] ?? 'status';
    const a = alvo(2) ?? { r: REC.deployments };
    if (sub === 'status' || sub === 'history') return { metodo: 'GET', verbo: `rollout ${sub}`, observa: sub === 'status', escreve: false, caminho: caminhoDe(a.r, ns, a.nome) };
    return { metodo: 'PATCH', verbo: `rollout ${sub}`, escreve: true, caminho: caminhoDe(a.r, ns, a.nome) };
  }
  if (verbo === 'scale') {
    const a = alvo(1) ?? { r: REC.deployments };
    return { metodo: 'PATCH', verbo, escreve: true, caminho: caminhoDe(a.r, ns, a.nome, 'scale') };
  }
  if (verbo === 'exec' || verbo === 'port-forward' || verbo === 'attach' || verbo === 'cp') {
    const a = alvo(1);
    const nome = a?.nome ?? pos[1];
    const r = a?.r ?? REC.pods;
    const sub = verbo === 'port-forward' ? 'portforward' : verbo === 'cp' ? 'exec' : verbo;
    return { metodo: 'POST', verbo, observa: true, escreve: false, caminho: caminhoDe(r, ns, nome, sub) };
  }
  if (verbo === 'top') {
    const a = alvo(1) ?? { r: REC.pods };
    return { metodo: 'GET', verbo, escreve: false, caminho: `/apis/metrics.k8s.io/v1beta1${a.r.global || ns === null ? '' : `/namespaces/${ns}`}/${a.r.plural}` };
  }
  if (verbo === 'version') return { metodo: 'GET', verbo, escreve: false, caminho: '/version' };
  if (verbo === 'api-resources' || verbo === 'api-versions') return { metodo: 'GET', verbo, escreve: false, caminho: '/apis' };
  if (verbo === 'explain') return { metodo: 'GET', verbo, escreve: false, caminho: '/openapi/v3' };
  if (verbo === 'cluster-info') return { metodo: 'GET', verbo, escreve: false, caminho: '/api/v1/namespaces/kube-system/services' };
  if (verbo === 'auth') return { metodo: 'POST', verbo: 'auth can-i', escreve: false, caminho: '/apis/authorization.k8s.io/v1/selfsubjectaccessreviews' };
  if (verbo === 'set') {
    const a = alvo(2) ?? { r: REC.deployments };
    return { metodo: 'PATCH', verbo: `set ${pos[1] ?? ''}`.trim(), escreve: true, caminho: caminhoDe(a.r, ns, a.nome) };
  }
  const metodo: Metodo | null = ESCRITA[verbo] ?? (LEITURA.has(verbo) ? 'GET' : null);
  if (!metodo) return null;
  const escreve = metodo !== 'GET';
  if (arquivo) {
    // o arquivo pode ter vários objetos: o caminho é por objeto, aqui vai a descrição
    return { metodo, verbo, escreve, observa, caminho: `${verbo === 'apply' ? 'server-side apply' : 'objetos'} de ${arquivo}` };
  }
  const a = alvo(1);
  if (!a) return { metodo, verbo, escreve, observa, caminho: pos[1] ? pos.slice(1).join(' ') : '/api' };
  // create namespace X / create deployment X: POST na coleção
  const nome = metodo === 'POST' ? undefined : a.nome;
  return { metodo, verbo, escreve, observa, caminho: caminhoDe(a.r, a.r.plural === 'namespaces' ? null : ns, nome) };
}
