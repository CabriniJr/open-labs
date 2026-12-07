import { describe, expect, it } from 'vitest';
import { inverter, lerCor, paraOklch, trocarValor } from './tema-escuro';

const L = (s: string) => paraOklch(lerCor(s)!)[0];

describe('tema escuro gerado', () => {
  it('branco vira fundo escuro, preto vira texto claro', () => {
    expect(trocarValor('background', '#fff', 'escuro')).toMatch(/^#[0-9a-f]{6}$/);
    expect(L(trocarValor('background', '#fff', 'escuro')!)).toBeLessThan(0.3);
    expect(L(trocarValor('color', '#000', 'escuro')!)).toBeGreaterThan(0.9);
  });
  it('no OLED o branco vira preto puro', () => {
    expect(trocarValor('background', '#ffffff', 'oled')).toBe('#000000');
    expect(trocarValor('background-color', 'white', 'oled')).toBe('#000000');
  });
  it('mantém o tom: o azul do link continua azul e legível', () => {
    const [r, g, b] = inverter(lerCor('#0b3a9e')!, 'escuro', true);
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
    expect(paraOklch([r, g, b, 1])[0]).toBeGreaterThan(0.6);
  });
  it('mantém a transparência', () => {
    expect(trocarValor('background', '#ffffff1a', 'escuro')).toMatch(/1a$/);
    expect(trocarValor('background', 'rgba(255, 255, 255, .5)', 'oled')).toBe('#00000080');
  });
  it('sombra escura continua sombra; gradientes e várias cores', () => {
    expect(trocarValor('box-shadow', '2px 3px 8px #0006', 'escuro')).toBeNull();
    expect(trocarValor('text-shadow', '0 1px #fff', 'oled')).toBe('0 1px #000000');
    expect(trocarValor('background', 'linear-gradient(#fff, #ece9d8 85%)', 'oled')).toMatch(/^linear-gradient\(#000000, #[0-9a-f]{6} 85%\)$/);
  });
  it('ignora o que não é cor', () => {
    expect(trocarValor('width', '#fff', 'escuro')).toBeNull();
    expect(trocarValor('background', 'url(x.svg) #fff', 'escuro')).toBeNull();
    expect(trocarValor('color', 'var(--ok)', 'escuro')).toBeNull();
  });
});

describe('regra monotônica', () => {
  it('fundo que já era escuro não clareia; texto branco não escurece', () => {
    expect(trocarValor('background', '#3b2a1a', 'escuro')).toBeNull();
    expect(trocarValor('color', '#fff', 'escuro')).toBeNull();
    expect(trocarValor('color', '#f4e6c8', 'oled')).toBeNull();
  });
  it('fundo colorido médio escurece sem perder o tom', () => {
    const v = trocarValor('background', '#6d8fd8', 'escuro')!;
    const [r, g, b] = lerCor(v)!;
    expect(b).toBeGreaterThan(r);
    expect(L(v)).toBeLessThan(L('#6d8fd8'));
  });
});
