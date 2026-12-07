import { describe, expect, it } from 'vitest';
import { aplicar, nivelDe, type Seq } from './sequencia';

const cmd = (text: string, code: number) => ({ kind: 'cmd', ok: code === 0, text, code });
const vazio: Seq = { n: 0, recorde: 0 };

describe('sequência de acertos', () => {
  it('soma acerto, objetivo vale 3 e erro apaga guardando o recorde', () => {
    let s = vazio;
    for (const c of ['cat /etc/hostname', 'ss -ltn', 'curl -s node-1:8080']) s = aplicar(s, cmd(c, 0), 1);
    s = aplicar(s, { kind: 'objective', ok: true, text: 'subiu' }, 2);
    expect(s.n).toBe(6);
    s = aplicar(s, cmd('curl node-1:9090', 7), 3);
    expect(s.n).toBe(0);
    expect(s.recorde).toBe(6);
    expect(s.apagou).toEqual({ n: 6, k: 3 });
  });
  it('não dá para farmar com ls, e Ctrl+C não apaga', () => {
    let s = aplicar(vazio, cmd('cat x', 0));
    s = aplicar(s, cmd('ls -la', 0));
    s = aplicar(s, cmd('clear', 0));
    s = aplicar(s, cmd('ping node-2', 130));
    s = aplicar(s, cmd('lsx', -1));
    expect(s.n).toBe(1);
  });
  it('avisa quando sobe de nível do fogo', () => {
    let s = vazio;
    for (let i = 0; i < 5; i++) s = aplicar(s, cmd(`echo ${i}`, 0), i);
    expect(nivelDe(s.n)).toBe(2);
    expect(s.subiu).toEqual({ nivel: 2, k: 4 });
    expect(nivelDe(20)).toBe(4);
    expect(nivelDe(2)).toBe(0);
  });
});
