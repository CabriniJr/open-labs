// Bancada da lente Planos: a PlanosView sozinha, com uma stack sintética e o
// tráfego chegando como a engine manda (um snapshot novo por segundo, com a
// janela de 8 s de log). Serve para medir (tools/bench-planos.cjs) sem cluster.
// ?apps=6&pods=3&rps=40   ·   window.__bench.parar() corta o tráfego
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanosView } from '../src/dimensoes/PlanosView';
import type { KubeHop, KubeObj, KubeState } from '../src/world';

const q = new URLSearchParams(location.search);
const APPS = +(q.get('apps') ?? 6), PODS = +(q.get('pods') ?? 3), RPS = +(q.get('rps') ?? 40), NOS = 3;
const ns = 'loja';
const o = (x: Partial<KubeObj> & { kind: string; name: string }): KubeObj => ({ uid: x.kind + '/' + x.name, status: 'Running', ready: 1, desired: 1, created: 0, ns, ...x });
const apps = Array.from({ length: APPS }, (_, i) => ['web', 'api', 'carrinho', 'estoque', 'pagamento', 'frete', 'busca', 'conta'][i] ?? `app${i}`);
const objetos: KubeObj[] = [
  ...Array.from({ length: NOS }, (_, i) => o({ kind: 'Node', name: `cluster-${i + 1}`, ns: undefined, status: 'Ready', ip: `10.77.0.${20 + i}` })),
  ...apps.flatMap((a, ai) => [
    o({ kind: 'Deployment', name: a }),
    o({ kind: 'ReplicaSet', name: `${a}-7f9c`, owner: 'Deployment/' + a }),
    ...Array.from({ length: PODS }, (_, k) => o({ kind: 'Pod', name: `${a}-7f9c-p${k}`, owner: `ReplicaSet/${a}-7f9c`, labels: { app: a }, node: `cluster-${((ai + k) % NOS) + 1}`, ip: `10.42.${ai}.${k + 2}` })),
    o({ kind: 'Service', name: a, selector: { app: a }, ip: `10.43.0.${ai + 10}`, ports: [8080] }),
  ]),
];
const pod = (a: number) => `${apps[a]}-7f9c-p${Math.floor(Math.random() * PODS)}`;

let janela: KubeHop[] = [];
let ligado = true;
function segundo(): KubeHop[] {
  const agora = Date.now(), novos: KubeHop[] = [];
  if (ligado) for (let i = 0; i < RPS; i++) {
    // um pedido desce a cadeia: fora → web → api → ... (profundidade 2 a APPS)
    const t = agora - 1000 + Math.random() * 1000, fundo = 1 + Math.floor(Math.random() * (APPS - 1));
    let de: string | undefined;
    for (let a = 0; a <= fundo; a++) {
      const para = pod(a), r = Math.random();
      novos.push({ de, deIP: de ? '' : '10.77.0.1', para, ns, metodo: 'GET', caminho: '/', status: r < 0.04 ? 503 : 200, ms: r > 0.9 ? 450 : 3 + Math.random() * 20, t: t + a });
      de = para;
    }
  }
  janela = [...janela.filter((h) => h.t > agora - 8000), ...novos];
  return janela;
}

function Bancada() {
  const [kube, setKube] = useState<KubeState>(() => ({ up: true, fase: 'pronto', cluster: 'k3s', maquina: 'cluster-1', context: 'k3s', namespace: ns, objetos, eventos: [], trafego: [] }));
  useEffect(() => {
    // como o WebSocket da engine: objeto novo a cada segundo, mesmo sem mudança
    const t = setInterval(() => setKube((k) => ({ ...k, objetos: objetos.map((x) => ({ ...x })), trafego: segundo() })), 1000);
    return () => clearInterval(t);
  }, []);
  return <PlanosView kube={kube} ns={ns} ativo />;
}
(window as unknown as { __bench: object }).__bench = { parar: () => { ligado = false; }, ligar: () => { ligado = true; } };
import('../src/dimensoes/dimensoes.css').then(() => createRoot(document.getElementById('raiz')!).render(<Bancada />));
