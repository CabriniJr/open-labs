import { describe, expect, it } from 'vitest';
import type { KubeHop, KubeObj } from '../world';
import { appDoPod, lenteLivre, medidas, nomeCurto, ordemDasApps, pedidosDe, planosDe, rotaDe, tomDa } from './planos';

const o = (x: Partial<KubeObj> & { kind: string; name: string }): KubeObj => ({ uid: x.kind + x.name, status: 'Running', ready: 1, desired: 1, created: 0, ns: 'loja', ...x });
const stack: KubeObj[] = [
  o({ kind: 'Node', name: 'cluster-1', ns: undefined }),
  ...['loja', 'api', 'estoque'].flatMap((a) => [
    o({ kind: 'Deployment', name: a }),
    o({ kind: 'ReplicaSet', name: `${a}-abc`, owner: 'Deployment' + a }),
    o({ kind: 'Pod', name: `${a}-abc-x1`, owner: `ReplicaSet${a}-abc`, labels: { app: a }, node: 'cluster-1', ip: `10.42.0.${a.length}` }),
    o({ kind: 'Service', name: a, selector: { app: a } }),
  ]),
];
const hop = (de: string | undefined, para: string, t: number, status = 200, ms = 2): KubeHop => ({ de, deIP: '', para, ns: 'loja', metodo: 'GET', caminho: '/', status, ms, t });

describe('planos', () => {
  it('acha a app do Pod pelo dono do dono', () => {
    expect(appDoPod(stack.find((x) => x.name === 'api-abc-x1')!, stack)).toBe('api');
    expect(nomeCurto('api-abc-x1', 'api')).toBe('x1');
  });
  it('ordena quem chama antes de quem é chamado', () => {
    expect(ordemDasApps(['estoque', 'api', 'loja'], [{ de: 'loja', para: 'api' }, { de: 'api', para: 'estoque' }])).toEqual(['loja', 'api', 'estoque']);
    expect(ordemDasApps(['b', 'a'], [{ de: 'a', para: 'a' }])).toEqual(['a', 'b']);
  });
  it('põe Services em cima, Pods no meio e Nodes embaixo', () => {
    const m = planosDe(stack, 'loja', [{ de: 'loja', para: 'api' }, { de: 'api', para: 'estoque' }]);
    expect(m.servicos.map((s) => s.app)).toEqual(['loja', 'api', 'estoque']);
    const svc = m.servicos[1], pod = m.pods.find((p) => p.app === 'api')!;
    expect(svc.p[1]).toBeLessThan(pod.p[1]);
    expect(pod.p[1]).toBeLessThan(pod.no!.p[1]);
    expect(m.pods.map((p) => p.app)).toEqual(['loja', 'api', 'estoque']);
    expect(svc.pods).toEqual(['api-abc-x1']);
  });
  it('o pedido sobe no Service e desce no Pod', () => {
    const m = planosDe(stack, 'loja', []);
    const r = rotaDe(m, hop('loja-abc-x1', 'api-abc-x1', 0))!;
    expect(r.match(/C/g)).toHaveLength(2);
    expect(rotaDe(m, hop(undefined, 'loja-abc-x1', 0))!.startsWith(`M${m.fora[0]} ${m.fora[1]}`)).toBe(true);
    expect(rotaDe(m, hop('x', 'sumiu', 0))).toBeNull();
  });
  it('junta os saltos do mesmo pedido em ordem de descida', () => {
    const app = (p?: string) => p?.split('-')[0];
    const g = pedidosDe([hop('api-abc-x1', 'estoque-abc-x1', 1000), hop('loja-abc-x1', 'api-abc-x1', 1001), hop('c', 'loja-abc-x1', 1003), hop('c', 'loja-abc-x1', 1800)], app, ['loja', 'api', 'estoque']);
    expect(g.map((x) => x.map((h) => app(h.para)))).toEqual([['loja', 'api', 'estoque'], ['loja']]);
  });
  it('mede taxa, erro e tempo por app', () => {
    const m = medidas([hop('a', 'api-abc-x1', 0, 200, 4), hop('a', 'api-abc-x1', 1, 502, 10)], (p) => p?.split('-')[0], 2).get('api')!;
    expect(m).toEqual({ n: 2, rps: 1, erros: 0.5, ms: 10 });
    expect(tomDa(hop('a', 'b', 0, 502))).toBe('erro');
    expect(tomDa(hop('a', 'b', 0, 200, 900))).toBe('lento');
  });
  it('libera lente por objetivo', () => {
    expect(lenteLivre('arvore', undefined, new Set())).toBe(true);
    expect(lenteLivre('planos', undefined, new Set())).toBe(false);
    expect(lenteLivre('planos', { planos: 'estoque' }, new Set())).toBe(false);
    expect(lenteLivre('planos', { planos: 'estoque' }, new Set(['estoque']))).toBe(true);
    expect(lenteLivre('planos', { planos: '' }, new Set())).toBe(true);
  });
});
