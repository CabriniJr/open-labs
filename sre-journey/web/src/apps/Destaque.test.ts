import { describe, expect, it } from 'vitest';
import { fatiar } from './Destaque';

describe('marca-texto', () => {
  it('fatia a linha nas partes, na ordem, sem perder caractere', () => {
    const d = { linha: 'aluno@node-1:~# ls -l /etc', partes: [{ trecho: 'ls', nota: '' }, { trecho: '-l', nota: '' }, { trecho: '/etc', nota: '' }] };
    const f = fatiar(d);
    expect(f.map((x) => x.txt).join('')).toBe(d.linha);
    expect(f.filter((x) => x.parte !== undefined).map((x) => x.txt)).toEqual(['ls', '-l', '/etc']);
  });
  it('trecho repetido: pega a ocorrência depois da parte anterior', () => {
    const f = fatiar({ linha: 'root root', partes: [{ trecho: 'root', nota: '' }, { trecho: 'root', nota: '' }] });
    expect(f.map((x) => x.txt)).toEqual(['root', ' ', 'root']);
  });
});
