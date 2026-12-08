import { describe, expect, it } from 'vitest';
import { colecao, encaixar, itemEm, sobrando, tamanho } from './loja';

const loja = { itens: [{ id: 'pato', nome: 'Pato', desc: '', preco: 15, w: 4, h: 4 }, { id: 'tapete', nome: 'Tapete', desc: '', preco: 80, w: 16, h: 5, chao: true }], tem: { pato: 2 }, certificados: ['lfcs'], canto: { w: 64, h: 40 } };

describe('loja do canto', () => {
  it('tamanho: do catálogo, e o quadro de certificado é 12×9', () => {
    expect(tamanho(loja, 'tapete')).toEqual({ w: 16, h: 5 });
    expect(tamanho(loja, 'cert:lfcs')).toEqual({ w: 12, h: 9 });
  });
  it('sobrando: o que tem menos o que já está no canto', () => {
    expect(sobrando(loja, [{ id: 'pato', x: 0, y: 0 }], 'pato')).toBe(1);
    expect(sobrando(loja, [], 'cert:lfcs')).toBe(1);
    expect(sobrando(loja, [], 'cert:cka')).toBe(0);
  });
  it('encaixar não deixa sair do canto', () => {
    expect(encaixar(0, 0, 4, 4, loja.canto)).toEqual({ x: 0, y: 0 });
    expect(encaixar(100, 100, 16, 5, loja.canto)).toEqual({ x: 48, y: 35 });
  });
  it('itemEm: o da frente ganha', () => {
    const d = [{ id: 'tapete', x: 0, y: 10 }, { id: 'pato', x: 2, y: 11 }];
    expect(itemEm(loja, d, 3, 12)).toBe(1);
    expect(itemEm(loja, d, 14, 12)).toBe(0);
    expect(itemEm(loja, d, 40, 30)).toBe(-1);
  });
  it('coleção conta itens diferentes', () => { expect(colecao(loja)).toEqual({ tem: 1, de: 2 }); });
});
