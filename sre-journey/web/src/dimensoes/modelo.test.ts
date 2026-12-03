import { describe, expect, it } from 'vitest';
import type { KubeObj, KubeState } from '../world';
import { CARD, arvoreDe, cameraPara, comandoPara, dimensaoDaApi, mundoDe, ordemDosNamespaces, podsDoServico, saudeDe } from './modelo';

let n = 0;
const o = (kind: string, name: string, extra: Partial<KubeObj> = {}): KubeObj =>
  ({ kind, name, uid: `${kind}-${name}-${n++}`, status: '', ready: 0, desired: 0, created: 0, ...extra });

// a loja da fase: web com 3 réplicas, um rollout antigo, um Service
const ns = o('Namespace', 'loja', { status: 'Active' });
const dep = o('Deployment', 'web', { ns: 'loja', status: 'Progressing', ready: 2, desired: 3, selector: { app: 'web' } });
const rs2 = o('ReplicaSet', 'web-2', { ns: 'loja', owner: dep.uid, revision: '2', status: 'Progressing', ready: 2, desired: 3 });
const rs1 = o('ReplicaSet', 'web-1', { ns: 'loja', owner: dep.uid, revision: '1', status: 'Old', desired: 0 });
const pods = ['a', 'b', 'c'].map((s, i) => o('Pod', `web-2-${s}`, { ns: 'loja', owner: rs2.uid, labels: { app: 'web' }, status: i < 2 ? 'Running' : 'ContainerCreating', ready: i < 2 ? 1 : 0, desired: 1 }));
const svc = o('Service', 'web', { ns: 'loja', selector: { app: 'web' }, ports: [80] });
const solto = o('Service', 'fantasma', { ns: 'loja', selector: { app: 'ninguem' } });
const sys = [o('Namespace', 'kube-system'), o('Namespace', 'default')];
const objs = [ns, dep, rs1, rs2, ...pods, svc, solto, ...sys, o('Node', 'cluster-1', { status: 'Ready' })];

const k = (p: Partial<KubeState>): KubeState => ({ up: true, fase: 'pronto', cluster: 'sj-k3s', maquina: 'cluster-1', context: '', namespace: '', objetos: [], eventos: [], ...p });

describe('dimensaoDaApi', () => {
  it('segue o kubectl: sem contexto, datacenter; contexto, cluster; namespace fixado, namespace', () => {
    expect(dimensaoDaApi(undefined)).toEqual({ nivel: 'datacenter' });
    expect(dimensaoDaApi(k({}))).toEqual({ nivel: 'datacenter' });
    expect(dimensaoDaApi(k({ context: 'sj' }))).toEqual({ nivel: 'cluster' });
    expect(dimensaoDaApi(k({ context: 'sj', namespace: 'loja' }))).toEqual({ nivel: 'namespace', ns: 'loja' });
  });
  it('ensina o comando de cada dimensão', () => {
    expect(comandoPara({ nivel: 'namespace', ns: 'loja' })).toBe('kubectl config set-context --current --namespace=loja');
  });
});

describe('saudeDe', () => {
  it('como o Argo: Pod pronto é healthy, criando é progressing, CrashLoop é degraded', () => {
    expect(pods.map((p) => saudeDe(p))).toEqual(['healthy', 'healthy', 'progressing']);
    expect(saudeDe({ ...pods[0], status: 'CrashLoopBackOff' })).toBe('degraded');
    expect(saudeDe(rs1)).toBe('old');
  });
  it('Service sem Pod que case com o seletor é missing; o namespace pega o pior', () => {
    expect(podsDoServico(svc, objs)).toHaveLength(3);
    expect(saudeDe(svc, objs)).toBe('healthy');
    expect(saudeDe(solto, objs)).toBe('missing');
    expect(saudeDe(ns, objs)).toBe('progressing');
  });
});

describe('arvoreDe', () => {
  const a = arvoreDe(objs, 'loja');
  const c = (uid: string) => a.cartoes.find((x) => x.id === uid)!;

  it('Deployment → ReplicaSet → Pod da esquerda para a direita, Service alinhado com os ReplicaSets', () => {
    expect([c(ns.uid).col, c(dep.uid).col, c(rs2.uid).col, c(pods[0].uid).col, c(svc.uid).col]).toEqual([0, 1, 2, 3, 2]);
  });
  it('o rollout mais novo vem primeiro e o pai fica no meio dos filhos', () => {
    expect(c(rs2.uid).y).toBeLessThan(c(rs1.uid).y);
    const ys = pods.map((p) => c(p.uid).y);
    expect(c(rs2.uid).y).toBe((Math.min(...ys) + Math.max(...ys)) / 2);
  });
  it('liga dono a filho e o Service aos Pods do seletor', () => {
    expect(a.arestas.filter((e) => e.tipo === 'seletor').map((e) => e.para).sort()).toEqual(pods.map((p) => p.uid).sort());
    expect(a.arestas.some((e) => e.de === rs2.uid && e.para === pods[2].uid)).toBe(true);
    expect(a.arestas.some((e) => e.de === solto.uid && e.tipo === 'seletor')).toBe(false);
  });
  it('nenhum cartão encosta em outro', () => {
    for (const p of a.cartoes) for (const q of a.cartoes) {
      if (p === q || p.col !== q.col) continue;
      expect(Math.abs(p.y - q.y)).toBeGreaterThanOrEqual(CARD.h);
    }
    for (const p of a.cartoes) expect(p.y + CARD.h).toBeLessThanOrEqual(a.h);
  });
  it('namespace vazio é só o cartão dele', () => {
    const v = arvoreDe(objs, 'default');
    expect(v.vazio).toBe(true);
    expect(v.cartoes).toHaveLength(1);
  });
});

describe('mundoDe e cameraPara', () => {
  it('os seus namespaces primeiro, os do sistema por último', () => {
    expect(ordemDosNamespaces(objs)).toEqual(['loja', 'default', 'kube-system']);
  });
  it('entrar no namespace é dar zoom no interior do tile dele, na proporção do viewport', () => {
    const m = mundoDe(objs);
    const t = m.tiles.find((x) => x.ns === 'loja')!;
    const cam = cameraPara(m, { nivel: 'namespace', ns: 'loja' }, 1.6);
    expect(cam.w / cam.h).toBeCloseTo(1.6);
    expect(cam.x).toBeLessThanOrEqual(t.interior.x);
    expect(cam.x + cam.w).toBeGreaterThanOrEqual(t.interior.x + t.interior.w);
    const tudo = cameraPara(m, { nivel: 'cluster' }, 1.6);
    expect(tudo.w).toBeGreaterThan(cam.w * 2);
  });
});
