// O modelo de cena: o que existe no mundo, sem nenhuma forma ainda. É
// derivado só do estado que a engine observou, com ids estáveis (nome do nó,
// nó:porta), para que a mesma coisa seja a mesma peça em todas as lentes.
// Puro e determinístico: testado em modelo.test.ts sem desenhar nada.
import type { NodeState, Proc } from '../world';

// A ordem é a da abstração: o ferro, a rede, o container, o orquestrador.
export type Lente = 'fisico' | 'rede' | 'docker' | 'k8s';
export const LENTES: { id: Lente; nome: string; tecla: string }[] = [
  { id: 'fisico', nome: 'Físico', tecla: '1' },
  { id: 'rede', nome: 'Rede', tecla: '2' },
  { id: 'docker', nome: 'Docker', tecla: '3' },
  { id: 'k8s', nome: 'Kubernetes', tecla: '4' },
];

export type Porta = { id: string; host: string; port: number; proc?: string; pid?: number; pod?: string };
/** Na lente Kubernetes, cada programa que roda numa máquina vira o Pod que ele
 *  seria no cluster. O shell não vira Pod: é você entrando (kubectl exec). */
export type Pod = { id: string; host: string; pid: number; nome: string };
export type Host = {
  id: string; ip: string; up: boolean; procs: Proc[]; portas: Porta[]; pods: Pod[];
  memMB: number; memMaxMB: number;
  /** na lente Docker: o container (sj-<nome>), a imagem, a rede e o limite de CPU */
  container: string; imagem: string; rede: string; cpus: number;
};
/** Um fio sempre liga algo à bridge: é uma rede só, um switch só. */
export type Fio = { id: string; de: string };
export type Grafo = {
  hosts: Host[];
  bridge: { id: 'br0'; rede: string };
  gateway: { id: 'gw'; ip: string };
  fios: Fio[];
};

export const BRIDGE = 'br0', GATEWAY = 'gw', CONTROL_PLANE = 'cp', MOTOR = 'dk';
export const SHELLS = new Set(['bash', 'sh', 'dash', 'zsh', 'login']);
export const MAX_PODS = 4;
export const portaId = (host: string, port: number) => `${host}:${port}`;
export const podId = (host: string, pid: number) => `pod:${host}:${pid}`;
export const fioDe = (de: string) => `fio:${de}`;

/** Rede /24 a partir de um IP (10.77.0.11 → 10.77.0.0/24). */
function rede24(ip: string) {
  const p = ip.split('.');
  return p.length === 4 ? `${p[0]}.${p[1]}.${p[2]}.0/24` : '';
}

export function cenaDe(nodes: NodeState[], gateway = ''): Grafo {
  const hosts: Host[] = [...nodes]
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }))
    .map((n) => {
      const dono = new Map((n.sockets ?? []).map((s) => [s.port, s]));
      const pods: Pod[] = (n.procs ?? []).filter((p) => !SHELLS.has(p.name)).slice(0, MAX_PODS)
        .map((p) => ({ id: podId(n.name, p.pid), host: n.name, pid: p.pid, nome: p.name }));
      const temPod = new Set(pods.map((p) => p.pid));
      return {
        id: n.name, ip: n.ip, up: n.up, procs: n.procs ?? [], memMB: n.memMB, memMaxMB: n.memMaxMB, pods,
        container: n.container ?? `sj-${n.name}`, imagem: n.imagem ?? '', rede: n.rede ?? 'sj-net', cpus: n.cpus ?? 0,
        portas: [...(n.listen ?? [])].sort((a, b) => a - b).map((port) => {
          const s = dono.get(port);
          const pod = s?.pid && temPod.has(s.pid) ? podId(n.name, s.pid) : undefined;
          return { id: portaId(n.name, port), host: n.name, port, proc: s?.proc, pid: s?.pid, ...(pod ? { pod } : {}) };
        }),
      };
    });
  const ip = gateway || (hosts[0] ? hosts[0].ip.replace(/\.\d+$/, '.1') : '');
  return {
    hosts,
    bridge: { id: BRIDGE, rede: rede24(hosts[0]?.ip ?? ip) },
    gateway: { id: GATEWAY, ip },
    fios: [...hosts.map((h) => ({ id: fioDe(h.id), de: h.id })), { id: fioDe(GATEWAY), de: GATEWAY }],
  };
}
