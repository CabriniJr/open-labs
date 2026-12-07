import { describe, expect, it } from 'vitest';
import { maisAtrasada, porAto, total } from './progresso';
import type { LevelInfo } from '../world';

const lv = (ato: number, stars: number, cert?: string) => ({ id: `${ato}-${stars}-${cert}`, ato, atoTitulo: `Ato ${ato}`, ordem: 0, titulo: '', stars, unlocked: true, current: false, certificacao: cert }) as LevelInfo;

describe('progresso', () => {
  it('total é a média das frentes, e frente vazia não conta', () => {
    expect(total([{ id: 'a', titulo: '', ico: '', tem: 1, de: 2 }, { id: 'b', titulo: '', ico: '', tem: 4, de: 4 }, { id: 'c', titulo: '', ico: '', tem: 0, de: 0 }])).toBeCloseTo(0.75);
  });
  it('por ato ignora as fases de certificação', () => {
    expect(porAto([lv(1, 3), lv(1, 0), lv(2, 2), lv(1, 3, 'lfcs')])).toEqual([
      { ato: 1, titulo: 'Ato 1', estrelas: 3, max: 6, fases: 2, feitas: 1 },
      { ato: 2, titulo: 'Ato 2', estrelas: 2, max: 3, fases: 1, feitas: 1 },
    ]);
  });
  it('o próximo passo é a frente mais atrasada que não acabou', () => {
    expect(maisAtrasada([{ id: 'a', titulo: '', ico: '', tem: 1, de: 2 }, { id: 'b', titulo: '', ico: '', tem: 0, de: 3 }, { id: 'c', titulo: '', ico: '', tem: 2, de: 2 }])?.id).toBe('b');
  });
});
