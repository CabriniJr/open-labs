import { describe, expect, it } from 'vitest';
import type { KubeHop, KubeObj } from '../world';
import { amostraDe, appDoPod, chaveDosPlanos, lenteLivre, pontoNa, medidas, nomeCurto, ordemDasApps, pedidosDe, planosDe, rotaDe, tomDa } from './planos';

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

  it('a chave dos planos ignora snapshot repetido e muda com o que muda o desenho', () => {
    const k = chaveDosPlanos(stack, 'loja');
    expect(chaveDosPlanos(stack.map((x) => ({ ...x, created: 99 })), 'loja')).toBe(k);
    expect(chaveDosPlanos(stack.map((x) => (x.name === 'api-abc-x1' ? { ...x, status: 'CrashLoopBackOff' } : x)), 'loja')).not.toBe(k);
    expect(chaveDosPlanos([...stack, o({ kind: 'Pod', name: 'outro', ns: 'kube-system' })], 'loja')).toBe(k);
  });

  it('anda pela rota amostrada', () => {
    const a = new Float32Array([0, 0, 10, 0, 10, 10]);
    expect(pontoNa(a, 0)).toEqual([0, 0]);
    expect(pontoNa(a, 0.25)).toEqual([5, 0]);
    expect(pontoNa(a, 1)).toEqual([10, 10]);
  });

  it('com tráfego demais mostra uma amostra, com prioridade para os erros', () => {
    const muitos = Array.from({ length: 100 }, (_, i) => ({ saltos: 3, erro: i === 57 }));
    const { mostrar, passo } = amostraDe(0, muitos, 140);
    expect(passo).toBeGreaterThan(1);
    expect(mostrar[57]).toBe(true);
    expect(mostrar.filter(Boolean).length * 6).toBeLessThanOrEqual(140 + 12);
    expect(amostraDe(0, muitos.slice(0, 5), 140).passo).toBe(1);
  });

  it('nem uma enxurrada de erros estoura a cota', () => {
    const erros = Array.from({ length: 500 }, () => ({ saltos: 4, erro: true }));
    const { mostrar } = amostraDe(0, erros, 140);
    expect(mostrar.filter(Boolean).length * 8).toBeLessThanOrEqual(140);
    // com a tela cheia, ainda passa um pouco (a cota mínima), não zero nem tudo
    const cheia = amostraDe(140, erros, 140).mostrar.filter(Boolean).length;
    expect(cheia).toBeGreaterThan(0); expect(cheia * 8).toBeLessThanOrEqual(140 / 4 + 8);
  });
});
