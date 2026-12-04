import { describe, expect, it } from 'vitest';
import { proximaFase } from './proxima';
import type { LevelInfo } from '../world';

const l = (id: string, o: Partial<LevelInfo> = {}): LevelInfo => ({ id, ato: 0, atoTitulo: '', ordem: 0, titulo: id, stars: 0, unlocked: true, current: false, ...o });

describe('próxima fase', () => {
  it('a seguinte do mesmo caminho, pulando as feitas e as trancadas', () => {
    const lv = [l('t1', { tutorial: 1, stars: 3 }), l('p1', { projeto: 'coop' }), l('t2', { tutorial: 2, trava: 'anterior' }), l('t3', { tutorial: 3 })];
    expect(proximaFase(lv, 't1')?.id).toBe('t3');
  });
  it('acabou o caminho: qualquer liberada', () => {
    const lv = [l('t1', { tutorial: 1, stars: 2 }), l('p1', { projeto: 'coop' })];
    expect(proximaFase(lv, 't1')?.id).toBe('p1');
  });
  it('certificação não pula para a campanha', () => {
    const lv = [l('t1', { tutorial: 1 }), l('a', { certificacao: 'c', stars: 1 }), l('p', { certificacao: 'c', prova: true, stars: 3 })];
    expect(proximaFase(lv, 'p')).toBeNull();
    expect(proximaFase([l('a', { certificacao: 'c', stars: 1 }), l('d', { certificacao: 'c' })], 'a')?.id).toBe('d');
  });
  it('nada a fazer: nenhuma', () => {
    expect(proximaFase([l('a', { stars: 1 }), l('b', { stars: 3 })], 'a')).toBeNull();
  });
});
