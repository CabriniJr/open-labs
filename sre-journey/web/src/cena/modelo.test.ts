import { describe, expect, it } from 'vitest';
import type { NodeState } from '../world';
import { BRIDGE, GATEWAY, cenaDe, fioDe, portaId } from './modelo';
import { NIVEL, RACK, caminho, layoutDe, reamostrar } from './layout';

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
    expect(g.hosts[0].portas).toEqual([{ id: 'node-1:8080', host: 'node-1', port: 8080, proc: 'python3', pid: 183 }]);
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

  it('dá posição para as mesmas peças nas duas lentes (é o que permite a passagem animada)', () => {
    const f = layoutDe(g, 'fisico'), r = layoutDe(g, 'rede');
    expect(Object.keys(f.pos).sort()).toEqual(Object.keys(r.pos).sort());
    expect(Object.keys(f.rotas).sort()).toEqual(Object.keys(r.rotas).sort());
    for (const id of Object.keys(f.rotas)) expect(f.rotas[id].length).toBe(r.rotas[id].length);
  });

  it('na Rede, a altura é a camada: bridge em L2, máquinas em L3, portas em L4', () => {
    const r = layoutDe(g, 'rede');
    expect(r.pos[BRIDGE][1]).toBe(NIVEL.l2);
    expect(r.pos['node-1'][1]).toBe(NIVEL.l3);
    expect(r.pos[GATEWAY][1]).toBe(NIVEL.l3);
    expect(r.pos[portaId('node-1', 8080)][1]).toBe(NIVEL.l4);
  });

  it('no Físico, a porta fica no patch panel, na frente do rack dela', () => {
    const f = layoutDe(g, 'fisico');
    const [x, , z] = f.pos['node-1'];
    const [px, py, pz] = f.pos[portaId('node-1', 8080)];
    expect(Math.abs(px - x)).toBeLessThan(RACK.w / 2);
    expect(py).toBeGreaterThan(0); expect(py).toBeLessThan(RACK.h);
    expect(pz).toBeGreaterThan(z + RACK.d / 2);
  });

  it('no Físico, os cabos passam pela bandeja, acima dos racks', () => {
    const f = layoutDe(g, 'fisico');
    const alto = Math.max(...f.rotas[fioDe('node-1')].map((p) => p[1]));
    expect(alto).toBeGreaterThan(RACK.h);
  });

  it('máquina nova abre espaço sem encostar em ninguém', () => {
    for (const n of [1, 2, 5, 12]) {
      const nos = Array.from({ length: n }, (_, i) => no(`node-${i + 1}`, `10.77.0.${11 + i}`));
      for (const lente of ['fisico', 'rede'] as const) {
        const l = layoutDe(cenaDe(nos), lente);
        const ps = nos.map((x) => l.pos[x.name]);
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
          expect(Math.hypot(ps[i][0] - ps[j][0], ps[i][2] - ps[j][2]), `${lente} com ${n}`).toBeGreaterThan(RACK.w + 0.8);
        }
      }
    }
  });

  it('a conexão do navegador sai do gateway, passa pela bridge e termina na porta', () => {
    for (const lente of ['fisico', 'rede'] as const) {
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
