import { describe, expect, it } from 'vitest';
import type { KubeObj } from '../world';
import { consultaDe, familiaDe, respostaDe } from './consulta';

const o = (p: Partial<KubeObj> & { kind: string; name: string; uid: string }): KubeObj => ({ status: 'Running', ready: 1, desired: 1, created: 0, ...p });
const OBJS: KubeObj[] = [
  o({ kind: 'Namespace', name: 'loja', uid: 'ns' }),
  o({ kind: 'Deployment', ns: 'loja', name: 'web', uid: 'd1', status: 'Healthy' }),
  o({ kind: 'ReplicaSet', ns: 'loja', name: 'web-1', uid: 'r1', owner: 'd1' }),
  o({ kind: 'ReplicaSet', ns: 'loja', name: 'web-0', uid: 'r0', owner: 'd1', desired: 0, ready: 0 }),
  o({ kind: 'Pod', ns: 'loja', name: 'web-1-a', uid: 'p1', owner: 'r1', labels: { app: 'web' } }),
  o({ kind: 'Pod', ns: 'loja', name: 'web-1-b', uid: 'p2', owner: 'r1', labels: { app: 'web' } }),
  o({ kind: 'Service', ns: 'loja', name: 'web', uid: 's1', selector: { app: 'web' } }),
  o({ kind: 'Deployment', ns: 'loja', name: 'api', uid: 'd2', status: 'Healthy' }),
  o({ kind: 'Pod', ns: 'kube-system', name: 'coredns-x', uid: 'p9', labels: { k8s: 'dns' } }),
];

describe('consultaDe', () => {
  it('lê get, describe, logs e os apelidos', () => {
    expect(consultaDe('kubectl get pods')).toMatchObject({ verbo: 'get', tipos: ['Pod'] });
    expect(consultaDe('kubectl get po -o wide')).toMatchObject({ tipos: ['Pod'] });
    expect(consultaDe('kubectl get po -o wide')!.nome).toBeUndefined();
    expect(consultaDe('kubectl describe deployment web')).toMatchObject({ verbo: 'describe', tipos: ['Deployment'], nome: 'web' });
    expect(consultaDe('kubectl logs deploy/web --tail 20')).toMatchObject({ verbo: 'logs', tipos: ['Deployment'], nome: 'web' });
    expect(consultaDe('kubectl logs web-1-a')).toMatchObject({ tipos: ['Pod'], nome: 'web-1-a' });
    expect(consultaDe('kubectl -n kube-system get pods')).toMatchObject({ ns: 'kube-system' });
    expect(consultaDe('kubectl get pods -A')).toMatchObject({ todos: true });
    expect(consultaDe('kubectl get deploy,svc')).toMatchObject({ tipos: ['Deployment', 'Service'] });
    expect(consultaDe('kubectl get pods -l app=web | grep Running')).toMatchObject({ rotulo: 'app=web' });
    expect(consultaDe('kubectl scale deployment web --replicas=3')).toMatchObject({ verbo: 'scale', nome: 'web' });
    expect(consultaDe('kubectl rollout status deployment/web')).toMatchObject({ verbo: 'rollout', tipos: ['Deployment'], nome: 'web' });
    expect(consultaDe('kubectl get all')!.tipos).toContain('Service');
  });
  it('ignora o que não olha recurso', () => {
    expect(consultaDe('kubectl apply -f web.yaml')).toBeNull();
    expect(consultaDe('kubectl config use-context sj')).toBeNull();
    expect(consultaDe('ls -la')).toBeNull();
    expect(consultaDe('kubectl get')).toBeNull();
    expect(consultaDe('kubectl get coisas')).toBeNull();
  });
});

describe('respostaDe', () => {
  it('lista do namespace atual, sem os ReplicaSets zerados', () => {
    const r = respostaDe(consultaDe('kubectl get rs,pods')!, OBJS, 'loja');
    expect(r.modo).toBe('lista');
    if (r.modo !== 'lista') return;
    expect(r.grupos[0].objs.map((x) => x.name)).toEqual(['web-1', 'web-1-a', 'web-1-b']);
  });
  it('-A junta os namespaces', () => {
    const r = respostaDe(consultaDe('kubectl get pods -A')!, OBJS, 'loja');
    expect(r.modo === 'lista' && r.grupos.map((g) => g.ns).sort()).toEqual(['kube-system', 'loja']);
  });
  it('um recurso com nome vira a família', () => {
    const r = respostaDe(consultaDe('kubectl describe deploy web')!, OBJS, 'loja');
    expect(r.modo).toBe('familia');
    if (r.modo === 'familia') expect([...r.uids].sort()).toEqual(['d1', 'p1', 'p2', 'r0', 'r1', 's1']);
  });
  it('o Service puxa os Pods e os donos deles', () => {
    expect([...familiaDe(OBJS[6], OBJS)].sort()).toEqual(['d1', 'p1', 'p2', 'r1', 's1']);
  });
  it('nome que não existe: nada', () => {
    expect(respostaDe(consultaDe('kubectl get deploy nao-tem')!, OBJS, 'loja').modo).toBe('nada');
  });
});
