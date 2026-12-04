import { describe, expect, it } from 'vitest';
import { careerOf } from './cargo';
import type { LevelInfo } from '../world';

const fase = (id: string, stars: number, certificacao?: string) =>
  ({ id, ato: 0, atoTitulo: '', ordem: 1, titulo: id, stars, unlocked: true, current: false, certificacao }) as LevelInfo;

describe('careerOf', () => {
  it('estrela de certificação não vira cargo', () => {
    const c = careerOf([fase('a', 3), fase('lpp1-01-aula', 3, 'lpp-1'), fase('lpp1-02', 3, 'lpp-1')]);
    expect(c.stars).toBe(3);
    expect(c.rank).toBe('Júnior I');
    expect(c.max).toBe(3);
  });
});
