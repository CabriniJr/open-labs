import { describe, expect, it } from 'vitest';
import { armadilhaPara, textoDoTerminal } from './armadilhas';

describe('armadilhas', () => {
  it('a da fase vem antes da genérica', () => {
    const fase = [{ saida: 'imported and not used', fala: ['import sobrando'] }];
    expect(armadilhaPara({ tipo: 'saida', texto: './main.go:9:2: "fmt" imported and not used' }, fase)?.fala[0]).toBe('import sobrando');
  });
  it('as genéricas valem em qualquer fase', () => {
    expect(armadilhaPara({ tipo: 'saida', texto: 'bash: hostnme: command not found' })?.fala[0]).toMatch(/não achou/);
  });
  it('comando e saída são gatilhos separados', () => {
    const fase = [{ cmd: '^python3 -m http.server', fala: ['aqui é Go'] }];
    expect(armadilhaPara({ tipo: 'cmd', texto: 'python3 -m http.server 8080' }, fase)).not.toBeNull();
    expect(armadilhaPara({ tipo: 'saida', texto: 'python3 -m http.server 8080' }, fase)).toBeNull();
  });
  it('limpa as cores do terminal', () => {
    expect(textoDoTerminal('\x1b[01;32maluno@node-1\x1b[00m:~# ls\r\n')).toBe('aluno@node-1:~# ls\n');
  });
});
