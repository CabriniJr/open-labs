// O modelo de cena: o que existe no mundo, sem nenhuma forma ainda. É
// derivado só do estado que a engine observou, com ids estáveis (nome do nó,
// nó:porta), para que a mesma coisa seja a mesma peça em todas as lentes.
// Puro e determinístico: testado em modelo.test.ts sem desenhar nada.
import type { NodeState, Proc } from '../world';

export type Lente = 'fisico' | 'rede';
export const LENTES: { id: Lente; nome: string; tecla: string }[] = [
  { id: 'fisico', nome: 'Físico', tecla: '1' },
  { id: 'rede', nome: 'Rede', tecla: '2' },
];

export type Porta = { id: string; host: string; port: number; proc?: string; pid?: number };
export type Host = {
  id: string; ip: string; up: boolean; procs: Proc[]; portas: Porta[];
  memMB: number; memMaxMB: number;
};
/** Um fio sempre liga algo à bridge: é uma rede só, um switch só. */
export type Fio = { id: string; de: string };
export type Grafo = {
  hosts: Host[];
  bridge: { id: 'br0'; rede: string };
  gateway: { id: 'gw'; ip: string };
  fios: Fio[];
};

export const BRIDGE = 'br0', GATEWAY = 'gw';
export const portaId = (host: string, port: number) => `${host}:${port}`;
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
      return {
        id: n.name, ip: n.ip, up: n.up, procs: n.procs ?? [], memMB: n.memMB, memMaxMB: n.memMaxMB,
        portas: [...(n.listen ?? [])].sort((a, b) => a - b).map((port) => {
          const s = dono.get(port);
          return { id: portaId(n.name, port), host: n.name, port, proc: s?.proc, pid: s?.pid };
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
