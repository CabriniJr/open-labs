import { describe, expect, it } from 'vitest';
import { olharPara } from './olhar';

describe('o olhar do Marcão', () => {
  it('segue o mouse nas 8 direções', () => {
    expect(olharPara(100, 0)).toBe('olha_d');
    expect(olharPara(-100, 0)).toBe('olha_e');
    expect(olharPara(0, -100)).toBe('olha_c');
    expect(olharPara(0, 100)).toBe('olha_b');
    expect(olharPara(-100, -100)).toBe('olha_ce'); // o canto de cima à esquerda (onde fica quase tudo)
    expect(olharPara(100, 100)).toBe('olha_bd');
  });
  it('mouse em cima do rosto: olha pra frente', () => { expect(olharPara(5, 5)).toBeNull(); });
});
