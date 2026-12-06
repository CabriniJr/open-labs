// ICONES_K8S: os mesmos desenhos do handbook de Kubernetes do OpenLabs
// (packages/kubernetes-domain/src/icones), traço 24×24, mais os papéis que a
// árvore do namespace precisa. Um papel tem o mesmo ícone em todo lugar.
const ponto = (x: number, y: number, r = 0.9) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

export type Glifo = { paths: readonly string[]; fill?: readonly string[] };

export const ICONES_K8S = {
  // do OpenLabs
  pod: { paths: ['M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9z', 'M12 8.5l3.5 2v4L12 16.5l-3.5-2v-4z'] },
  node: { paths: ['M4 4h16v6H4z', 'M4 14h16v6H4z'], fill: [ponto(7, 7), ponto(7, 17)] },
  scheduler: { paths: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v5', 'M16 3v5', 'M9 15l2 2 4-4'] },
  controller: { paths: ['M20 12a8 8 0 1 1-2.3-5.7', 'M20 4v4.5h-4.5', 'M12 8v4l3 2'] },
  apiserver: { paths: ['M12 3l8 4v5c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V7z', 'M9 12h6', 'M12 9v6'] },
  // novos, no mesmo traço
  namespace: { paths: ['M3 6.5h6l2 2h10v10.5H3z', 'M3 10.5h18'] },
  deployment: { paths: ['M4 7h11v11H4z', 'M8 3.5h12v12', 'M7.5 12.5l2 2 3.5-4'] },
  replicaset: { paths: ['M3 9h8v8H3z', 'M13 9h8v8h-8z', 'M7 5h10', 'M12 5v4'] },
  service: { paths: ['M3 12h5', 'M16 12h5', 'M8 7h8v10H8z', 'M18.5 9.5L21 12l-2.5 2.5'], fill: [ponto(12, 12, 1.4)] },
  etcd: { paths: ['M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3z', 'M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3', 'M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'] },
  cluster: { paths: ['M12 3l2.2 3.8H9.8z', 'M4 17l3.8-2.2v4.4z', 'M20 17l-3.8 2.2v-4.4z', 'M12 7v5l-5 3.4', 'M12 12l5 3.4'], fill: [ponto(12, 12, 2)] },
  planos: { paths: ['M3 7.5L7 4h14l-4 3.5z', 'M3 13.5L7 10h14l-4 3.5z', 'M3 19.5L7 16h14l-4 3.5z'] },
  arvore: { paths: ['M3 5h6v4H3z', 'M15 3h6v4h-6z', 'M15 10h6v4h-6z', 'M15 17h6v4h-6z', 'M9 7h3v12h3', 'M12 5h3', 'M12 12h3'] },
  datacenter: { paths: ['M3 4h7v16H3z', 'M14 4h7v16h-7z', 'M5 8h3', 'M5 12h3', 'M16 8h3', 'M16 12h3'] },
} as const satisfies Record<string, Glifo>;

export type IconeK8s = keyof typeof ICONES_K8S;

export const ICONE_DO_TIPO: Record<string, IconeK8s> = {
  Namespace: 'namespace', Deployment: 'deployment', ReplicaSet: 'replicaset', Pod: 'pod', Service: 'service', Node: 'node',
};
