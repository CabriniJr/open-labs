import { describe, expect, it } from 'vitest';
import { batidas, marcaoDigita, noRastro, rotuloDe } from './teclas';

const t = (key: string, mod: Partial<{ ctrlKey: boolean; altKey: boolean; metaKey: boolean }> = {}) =>
  ({ key, ctrlKey: false, altKey: false, metaKey: false, ...mod });

describe('teclas do Marcão', () => {
  it('letra é a própria letra; especiais viram símbolo', () => {
    expect(rotuloDe(t('k'))).toBe('k');
    expect(rotuloDe(t(' '))).toBe('␣');
    expect(rotuloDe(t('Enter'))).toBe('⏎');
    expect(rotuloDe(t('ArrowUp'))).toBe('↑');
    expect(rotuloDe(t('F5'))).toBe('F5');
  });
  it('só modificador não conta; combinação mostra o atalho', () => {
    expect(rotuloDe(t('Shift'))).toBeNull();
    expect(rotuloDe(t('Control', { ctrlKey: true }))).toBeNull();
    expect(rotuloDe(t('c', { ctrlKey: true }))).toBe('Ctrl+C');
    expect(rotuloDe(t('x', { altKey: true }))).toBe('Alt+X');
  });
  it('campo de senha não vaza a tecla', () => {
    expect(rotuloDe(t('s'), true)).toBe('•');
  });
  it('a tampa guarda o fim do que foi digitado', () => {
    let r = '';
    for (const c of 'kubectl get') r = noRastro(r, c === ' ' ? '␣' : c);
    expect(r).toBe('ubectl get');
    expect(noRastro(r, '⌫')).toBe('ubectl ge');
    expect(noRastro(r, '⏎')).toBe('');
    expect(noRastro('ab', 'Ctrl+C')).toBe('ab');
  });
  it('a demonstração bate como o jogador: pedaço vira uma batida, a mão alterna, Enter limpa a tampa', () => {
    marcaoDigita('kub');
    const a = batidas.get()!;
    expect(a.rotulo).toBe('b');
    expect(a.rastro.endsWith('kub')).toBe(true);
    marcaoDigita('ectl get');
    const b = batidas.get()!;
    expect(b.lado).not.toBe(a.lado);
    expect(b.rotulo).toBe('t');
    expect(b.rastro).toBe('ubectl get');
    marcaoDigita('\n');
    expect(batidas.get()!.rotulo).toBe('⏎');
    expect(batidas.get()!.rastro).toBe('');
  });
});
