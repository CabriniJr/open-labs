import { describe, expect, it } from 'vitest';
import { caber, reencaixar } from './encaixe';

describe('reencaixar janelas quando a tela muda', () => {
  it('janela intocada vai para o padrão da tela nova', () => {
    const antes = { x: 96, y: 8, w: 1174, h: 700 }, agora = { x: 96, y: 8, w: 2198, h: 1300 };
    expect(reencaixar(antes, antes, agora, 2304, 1440)).toEqual(agora);
  });
  it('janela mexida que não cabe encolhe e volta para dentro', () => {
    const g = { x: 900, y: 300, w: 900, h: 700 };
    expect(reencaixar(g, { x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }, 1366, 768)).toEqual({ x: 466, y: 34, w: 900, h: 700 });
  });
  it('janela maior que a tela fica do tamanho da tela', () => {
    expect(caber({ x: -50, y: -10, w: 3000, h: 2000 }, 1280, 686)).toEqual({ x: 0, y: 0, w: 1280, h: 686 });
  });
  it('janela que cabe e está dentro não muda', () => {
    const g = { x: 200, y: 100, w: 600, h: 400 };
    expect(caber(g, 1920, 1046)).toEqual(g);
  });
});
