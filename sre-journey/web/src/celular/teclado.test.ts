import { describe, expect, it } from 'vitest';
import { alternar, aplicar, atalhosDe, comCtrl, depois, SETA } from './teclado';

describe('teclado do celular', () => {
  it('Ctrl vira o código de controle', () => {
    expect(comCtrl('c')).toBe('\x03');
    expect(comCtrl('X')).toBe('\x18');
    expect(comCtrl('[')).toBe('\x1b');
  });
  it('modificador de uma tecla solta depois; preso fica', () => {
    const uma = { ctrl: 'uma' as const, alt: 'solto' as const };
    expect(aplicar('o', uma)).toEqual({ saida: '\x0f', gastou: true });
    expect(depois(uma).ctrl).toBe('solto');
    expect(depois({ ctrl: 'preso', alt: 'solto' }).ctrl).toBe('preso');
    expect(aplicar('b', { ctrl: 'solto', alt: 'uma' }).saida).toBe('\x1bb');
    expect(aplicar(SETA.esq, uma).saida).toBe('\x1b[1;5D');
    expect(aplicar('ls', { ctrl: 'solto', alt: 'solto' })).toEqual({ saida: 'ls', gastou: false });
  });
  it('dois toques travam, o terceiro solta', () => {
    expect(alternar('solto')).toBe('uma');
    expect(alternar('uma')).toBe('preso');
    expect(alternar('preso')).toBe('solto');
  });
  it('os atalhos saem do que está entre crases no anotar', () => {
    expect(atalhosDe(['`ps aux` lista tudo; `kill -9` é o último recurso', 'repete `ps aux`'])).toEqual(['ps aux', 'kill -9']);
  });
});
