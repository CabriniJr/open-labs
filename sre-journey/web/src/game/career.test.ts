import { describe, expect, it } from 'vitest';
import { careerOf } from './cargo';
import type { Capitulo, LevelInfo, Progresso } from '../world';

const fase = (id: string, stars: number, certificacao?: string) =>
  ({ id, ato: 0, atoTitulo: '', ordem: 1, titulo: id, stars, unlocked: true, current: false, certificacao }) as LevelInfo;
const cap = (id: string, cargo: string, xpDe: number, xpAte: number) => ({ id, titulo: id, ico: '', cargo, xpDe, xpAte, ensina: '' }) as Capitulo;
const caps = [cap('garagem', 'Desempregado', 0, 1200), cap('ifomi', 'Estagiário', 1200, 2400)];

describe('careerOf', () => {
  it('o cargo vem do capítulo; estrela de certificação não conta', () => {
    const p = { xp: 500, capitulo: caps[0], capitulos: caps, frac: 500 / 1200 } as Progresso;
    const c = careerOf([fase('a', 3), fase('lpp1-01-aula', 3, 'lpp-1')], p);
    expect(c.stars).toBe(3);
    expect(c.max).toBe(3);
    expect(c.rank).toBe('Desempregado');
    expect(c.next).toBe('Estagiário');
    expect(c.nextAt).toBe(1200);
  });
  it('no último capítulo não há próximo', () => {
    const c = careerOf([], { xp: 2000, capitulo: caps[1], capitulos: caps, frac: 0.6 } as Progresso);
    expect(c.next).toBeNull();
  });
});
