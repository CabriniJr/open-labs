import { describe, expect, it } from 'vitest';
import { efeitoDe, linhasDaTabela, maquinasDo, roteiroDa } from './roteiro';

describe('linhasDaTabela', () => {
  it('lê a tabela do kubectl', () => {
    const s = 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-5f7c8d9b6c-m4tq2   1/1     Running   0          2m\nweb-5f7c8d9b6c-x9   0/1     Pending   0          1s\n';
    expect(linhasDaTabela(s)).toEqual([{ nome: 'web-5f7c8d9b6c-m4tq2', estado: 'Running' }, { nome: 'web-5f7c8d9b6c-x9', estado: 'Pending' }]);
  });
  it('não inventa tabela em saída comum', () => {
    expect(linhasDaTabela('configmap/loja-config created')).toEqual([]);
  });
});

describe('efeitoDe', () => {
  it('get pods vira cartões de Pod', () => {
    const e = efeitoDe('kubectl get pods', 'NAME  READY  STATUS\napi-1  1/1  Running\n');
    expect(e).toMatchObject({ tipo: 'cartoes', tipoObj: 'Pod', itens: [{ nome: 'api-1', estado: 'Running' }] });
  });
  it('servidor em background abre porta, curl manda pacote', () => {
    expect(efeitoDe('python3 -m http.server 8080 &', '', 'node-1')).toEqual({ tipo: 'porta', no: 'node-1', porta: 8080 });
    expect(efeitoDe('curl node-2:8080', '<html>', 'node-1')).toEqual({ tipo: 'pacote', de: 'node-1', para: 'node-2', ok: true });
    expect(efeitoDe('curl localhost:9999', 'curl: (7) Failed to connect', 'node-1')).toMatchObject({ para: 'node-1', ok: false });
  });
  it('a porta pode vir do log do servidor; erro de compilação não abre porta', () => {
    expect(efeitoDe('kill %1 && cd ~/site && go run main.go &', '2026/12/03 servidor subindo na :8080', 'node-1')).toEqual({ tipo: 'porta', no: 'node-1', porta: 8080 });
    expect(efeitoDe('cd ~/site && go run main.go', './main.go:9:2: "fmt" imported and not used')).toEqual({ tipo: 'nada' });
  });
  it('arquivo e nada', () => {
    expect(efeitoDe('echo oi > notas.txt')).toMatchObject({ tipo: 'arquivo', nome: 'notas.txt' });
    expect(efeitoDe('hostname')).toEqual({ tipo: 'nada' });
  });
});

describe('roteiroDa', () => {
  it('abre, um passo por snippet, fecha; máquinas dos snippets', () => {
    const r = roteiroDa({ titulo: 'Service', texto: '', anotar: ['`kubectl expose`'], snippets: [
      { cmd: 'kubectl get pods', no: 'estacao', saida: 'NAME  READY  STATUS\nweb-1  1/1  Running\n', nota: 'olha o **STATUS**' },
      { cmd: 'curl web:80', no: 'estacao' },
    ] });
    expect(r).toHaveLength(4);
    expect(r[1].fala).toBe('Olha o STATUS');
    expect(r[0].fala).toContain('kubectl expose');
    expect(maquinasDo(r)).toEqual(['estacao', 'web', 'cluster']);   // kubectl fala com a API
  });
});

describe('a tela do Marcão (demo:)', () => {
  it('a demo vem depois dos snippets, marcada como dele, e o kubectl leva o cluster para o mini viewport', () => {
    const r = roteiroDa({ titulo: 'Na nuvem', texto: '', demo: [
      { cmd: 'kubectl get pod quebrado', no: 'notebook', saida: 'NAME  READY  STATUS\nquebrado  0/1  CrashLoopBackOff\n', nota: 'o STATUS' },
    ] });
    expect(r.map((p) => !!p.dele)).toEqual([false, true, true, false]);
    expect(r[1].fala).toContain('cluster da firma');
    expect(r[2]).toMatchObject({ api: true, no: 'notebook', efeito: { tipo: 'cartoes', tipoObj: 'Pod' } });
    expect(maquinasDo(r)).toEqual(['notebook', 'cluster']);
  });
  it('fase com cluster: a estação fica, o cluster-1 vira a API', () => {
    const r = roteiroDa({ titulo: 'x', texto: '', snippets: [{ cmd: 'kubectl get nodes', no: 'estacao', saida: '' }] }, { cluster: true });
    expect(maquinasDo(r, true)).toEqual(['estacao', 'cluster']);
  });
  it('sem kubectl, sem cluster', () => {
    const r = roteiroDa({ titulo: 'x', texto: '', demo: [{ cmd: 'cat app.conf', no: 'node-1', saida: 'porta=8080' }] });
    expect(maquinasDo(r)).toEqual(['node-1']);
    expect(r[1].fala).toBe('Olha na minha máquina.');
  });
});
