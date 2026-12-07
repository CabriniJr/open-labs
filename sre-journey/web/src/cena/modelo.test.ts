import { describe, expect, it } from 'vitest';
import type { NodeState } from '../world';
import { BRIDGE, CONTROL_PLANE, GATEWAY, MOTOR, cenaDe, fioDe, podId, portaId } from './modelo';
import { CARD, DOCKER, K8S, NIVEL, RACK, SERVIDOR, SWITCH_Y, caminho, layoutDe, rackId, reamostrar } from './layout';

const no = (name: string, ip: string, extra: Partial<NodeState> = {}): NodeState =>
  ({ name, ip, up: true, procs: [], listen: [], memMB: 10, memMaxMB: 256, ...extra });

// a fase 2: o python ouvindo na 8080 do node-1, o node-2 vazio
const fase2 = [
  no('node-2', '10.77.0.12'),
  no('node-1', '10.77.0.11', {
    procs: [{ pid: 20, name: 'bash', args: 'bash' }, { pid: 183, ppid: 20, name: 'python3', args: 'python3 -m http.server 8080' }],
    listen: [8080], sockets: [{ port: 8080, pid: 183, proc: 'python3' }],
  }),
];

describe('cenaDe', () => {
  it('liga a porta ao processo dono e ordena as máquinas pelo nome', () => {
    const g = cenaDe(fase2);
    expect(g.hosts.map((h) => h.id)).toEqual(['node-1', 'node-2']);
    expect(g.hosts[0].portas).toEqual([{ id: 'node-1:8080', host: 'node-1', port: 8080, proc: 'python3', pid: 183, pod: podId('node-1', 183) }]);
  });
  it('cada programa vira um Pod; o shell não (é você entrando, o kubectl exec)', () => {
    const g = cenaDe(fase2);
    expect(g.hosts[0].pods).toEqual([{ id: podId('node-1', 183), host: 'node-1', pid: 183, nome: 'python3' }]);
    expect(g.hosts[1].pods).toEqual([]);
  });
  it('é uma rede só: todo fio vai para a bridge, inclusive o da sua máquina', () => {
    const g = cenaDe(fase2, '10.77.0.1');
    expect(g.fios.map((f) => f.de)).toEqual(['node-1', 'node-2', GATEWAY]);
    expect(g.bridge.rede).toBe('10.77.0.0/24');
    expect(g.gateway.ip).toBe('10.77.0.1');
  });
  it('não depende da ordem em que a engine mandou', () => {
    expect(cenaDe([...fase2].reverse())).toEqual(cenaDe(fase2));
  });
});

describe('layoutDe', () => {
  const g = cenaDe(fase2);

  const lentes = ['fisico', 'rede', 'docker', 'k8s'] as const;

  it('dá posição para as mesmas peças em todas as lentes (é o que permite a passagem animada)', () => {
    const [f, ...outras] = lentes.map((l) => layoutDe(g, l));
    for (const o of outras) {
      expect(Object.keys(o.pos).sort()).toEqual(Object.keys(f.pos).sort());
      expect(Object.keys(o.rotas).sort()).toEqual(Object.keys(f.rotas).sort());
      for (const id of Object.keys(f.rotas)) expect(o.rotas[id].length).toBe(f.rotas[id].length);
    }
  });

  it('na Rede, a altura é a camada: bridge em L2, máquinas em L3, portas em L4', () => {
    const r = layoutDe(g, 'rede');
    expect(r.pos[BRIDGE][1]).toBe(NIVEL.l2);
    expect(r.pos['node-1'][1]).toBe(NIVEL.l3);
    expect(r.pos[GATEWAY][1]).toBe(NIVEL.l3);
    expect(r.pos[portaId('node-1', 8080)][1]).toBe(NIVEL.l4);
  });

  it('no Docker, cada máquina é um container no engine, com os processos dentro e as portas no teto', () => {
    const d = layoutDe(g, 'docker');
    const ctr = d.pos['node-1'], proc = d.pos[podId('node-1', 183)], porta = d.pos[portaId('node-1', 8080)];
    expect(ctr[1]).toBe(DOCKER.base);
    expect(d.pos[MOTOR][1]).toBe(0); // a laje embaixo de todos
    // a laje cobre todos os containers
    for (const h of g.hosts) expect(Math.abs(d.pos[h.id][0] - d.pos[MOTOR][0])).toBeLessThan(d.motor / 2);
    // o processo dentro do vidro, a porta acima do teto
    expect(proc[1]).toBeGreaterThan(DOCKER.base); expect(proc[1]).toBeLessThan(DOCKER.base + DOCKER.alto);
    expect(Math.abs(proc[0] - ctr[0])).toBeLessThan((DOCKER.passo - 0.6) / 2);
    expect(porta[1]).toBeGreaterThan(DOCKER.base + DOCKER.alto);
  });

  it('a engine conta o que a máquina é: container, imagem, rede e CPU (com padrão se faltar)', () => {
    const [h] = cenaDe([no('node-1', '10.77.0.11', { container: 'sj-node-1', imagem: 'sre-journey/node:latest', rede: 'sj-net', cpus: 0.5 })]).hosts;
    expect([h.container, h.imagem, h.rede, h.cpus]).toEqual(['sj-node-1', 'sre-journey/node:latest', 'sj-net', 0.5]);
    const [v] = cenaDe([no('web', '10.77.0.20')]).hosts;
    expect([v.container, v.rede]).toEqual(['sj-web', 'sj-net']);
  });

  it('no Kubernetes, o Pod fica em cima do Node dele e a porta no Pod do processo dono', () => {
    const k = layoutDe(g, 'k8s');
    const pod = k.pos[podId('node-1', 183)], node = k.pos['node-1'], porta = k.pos[portaId('node-1', 8080)];
    expect(pod[1]).toBe(K8S.pod); expect(node[1]).toBe(K8S.base);
    expect(Math.abs(pod[0] - node[0])).toBeLessThan(K8S.passo / 2);
    expect(porta[0]).toBe(pod[0]); expect(porta[1]).toBe(K8S.porta);
    expect(k.pos[CONTROL_PLANE][0]).toBeLessThan(node[0]); // o control plane, à esquerda (chega no Ato 2)
  });

  it('no Físico é o padrão de datacenter: servidores no rack, de cima para baixo, e o switch no topo', () => {
    const f = layoutDe(g, 'fisico');
    expect(f.racks).toBe(1);
    expect(f.pos['node-1'][1]).toBeGreaterThan(f.pos['node-2'][1]);
    expect(f.pos['node-1'][0]).toBe(f.pos[rackId(0)][0]);
    expect(f.pos[BRIDGE][1]).toBe(SWITCH_Y);
    expect(f.pos[BRIDGE][1]).toBeGreaterThan(f.pos['node-1'][1]);
  });

  it('no Físico, a porta fica na frente do servidor dela', () => {
    const f = layoutDe(g, 'fisico');
    const [x, y, z] = f.pos['node-1'];
    const [px, py, pz] = f.pos[portaId('node-1', 8080)];
    expect(Math.abs(px - x)).toBeLessThan(SERVIDOR.w / 2);
    expect(py).toBe(y);
    expect(pz).toBeGreaterThan(z + SERVIDOR.d / 2);
  });

  it('no Físico, cabo de outro rack passa pela bandeja, acima dos racks; todos chegam no switch', () => {
    const nos = Array.from({ length: 8 }, (_, i) => no(`node-${i + 1}`, `10.77.0.${11 + i}`));
    const f = layoutDe(cenaDe(nos), 'fisico');
    expect(f.racks).toBe(2);
    expect(Math.max(...f.rotas[fioDe('node-7')].map((p) => p[1]))).toBeGreaterThan(RACK.h);
    expect(Math.max(...f.rotas[fioDe('node-1')].map((p) => p[1]))).toBeLessThanOrEqual(SWITCH_Y + 1e-9);
    for (const n of nos) expect(f.rotas[fioDe(n.name)].at(-1)![1]).toBeCloseTo(SWITCH_Y);
  });

  it('máquina nova abre espaço sem encostar em ninguém', () => {
    for (const n of [1, 2, 5, 12]) {
      const nos = Array.from({ length: n }, (_, i) => no(`node-${i + 1}`, `10.77.0.${11 + i}`));
      for (const lente of lentes) {
        const l = layoutDe(cenaDe(nos), lente);
        const ps = nos.map((x) => l.pos[x.name]);
        const min = lente === 'fisico' ? SERVIDOR.h : lente === 'rede' ? CARD : K8S.passo - 0.5;
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
          expect(Math.hypot(ps[i][0] - ps[j][0], ps[i][1] - ps[j][1], ps[i][2] - ps[j][2]), `${lente} com ${n}`).toBeGreaterThan(min);
        }
      }
    }
  });

  it('a conexão do navegador sai do gateway, passa pela bridge e termina na porta', () => {
    for (const lente of lentes) {
      const l = layoutDe(g, lente);
      const c = caminho(l, GATEWAY, 'node-1', portaId('node-1', 8080));
      expect(c[0]).toEqual(l.rotas[fioDe(GATEWAY)][0]);
      expect(c[c.length - 1]).toEqual(l.pos[portaId('node-1', 8080)]);
    }
  });
});

describe('reamostrar', () => {
  it('espaça os pontos por igual', () => {
    const p = reamostrar([[0, 0, 0], [1, 0, 0], [1, 3, 0]], 5);
    expect(p).toHaveLength(5);
    expect(p[2]).toEqual([1, 1, 0]);
    expect(p[4]).toEqual([1, 3, 0]);
  });
});
