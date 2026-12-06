import { describe, expect, it } from 'vitest';
import { auraDe, deltaParaMostrar, falaDaAura, nivelDaAura } from './aura';

describe('aura', () => {
  it('é a reputação ×10, presa entre 0 e 1000', () => {
    expect(auraDe(74.23)).toBe(742);
    expect(auraDe(120)).toBe(1000);
    expect(auraDe(-3)).toBe(0);
  });
  it('degraus', () => {
    expect(nivelDaAura(950).tom).toBe('lenda');
    expect(nivelDaAura(300).nome).toBe('aura negativa');
  });
  it('só reage a mudança que se nota; queda pesa mais cedo', () => {
    expect(deltaParaMostrar(14)).toBeNull();
    expect(deltaParaMostrar(31)).toBe(30);
    expect(deltaParaMostrar(-40)).toBeNull();
    expect(deltaParaMostrar(-204)).toBe(-200);
  });
  it('o Marcão só comenta o que é grande', () => {
    expect(falaDaAura(-30, 'loja')).toBeNull();
    expect(falaDaAura(-200, 'loja')).toContain('-200 de aura');
  });
});
