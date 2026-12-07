import { describe, expect, it } from 'vitest';
import { pedidosDe } from './pedido';

const um = (l: string, ns = 'loja') => pedidosDe(l, ns)[0];

describe('o kubectl vira pedido HTTP', () => {
  it('leitura: GET no caminho da API, no namespace atual', () => {
    expect(um('kubectl get pods')).toMatchObject({ metodo: 'GET', caminho: '/api/v1/namespaces/loja/pods', escreve: false });
    expect(um('kubectl get deploy api -n obs')).toMatchObject({ caminho: '/apis/apps/v1/namespaces/obs/deployments/api' });
    expect(um('kubectl get pods -A')).toMatchObject({ caminho: '/api/v1/pods' });
    expect(um('kubectl get nodes')).toMatchObject({ caminho: '/api/v1/nodes' });
    expect(um('kubectl describe pod -l app=api')).toMatchObject({ metodo: 'GET', caminho: '/api/v1/namespaces/loja/pods' });
  });
  it('logs e watch', () => {
    expect(um('kubectl logs deploy/site')).toMatchObject({ caminho: '/apis/apps/v1/namespaces/loja/deployments/site' });
    expect(um('kubectl logs web-1 --tail=5')).toMatchObject({ caminho: '/api/v1/namespaces/loja/pods/web-1/log' });
    expect(um('kubectl get pods -w')).toMatchObject({ observa: true });
    expect(um('kubectl rollout status deploy/prometheus')).toMatchObject({ metodo: 'GET', observa: true });
  });
  it('escrita: o método certo e grava no etcd', () => {
    expect(um('kubectl scale deploy/api --replicas=3')).toMatchObject({ metodo: 'PATCH', caminho: '/apis/apps/v1/namespaces/loja/deployments/api/scale', escreve: true });
    expect(um('kubectl delete pod web-1')).toMatchObject({ metodo: 'DELETE', caminho: '/api/v1/namespaces/loja/pods/web-1' });
    expect(um('kubectl create namespace obs')).toMatchObject({ metodo: 'POST', caminho: '/api/v1/namespaces' });
    expect(um('kubectl apply -f app.yaml')).toMatchObject({ metodo: 'PATCH', caminho: 'server-side apply de app.yaml', escreve: true });
    expect(um('kubectl rollout restart deployment prometheus')).toMatchObject({ metodo: 'PATCH', escreve: true });
  });
  it('config não fala com a API; linhas com pipe e &&', () => {
    expect(pedidosDe('kubectl config use-context sj')).toEqual([]);
    expect(pedidosDe('ls -la')).toEqual([]);
    expect(um("kubectl -n loja logs -l app=nginx --since=1m --tail=-1 | grep ' 504 '")).toMatchObject({ caminho: '/api/v1/namespaces/loja/pods/log' });
    expect(pedidosDe('kubectl apply -f a.yaml && kubectl rollout status deploy/x', 'obs').map((p) => p.metodo)).toEqual(['PATCH', 'GET']);
  });
});
