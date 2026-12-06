import { describe, expect, it } from 'vitest';
import { brl, dicaDe, diasAteQuebrar, disponibilidade, fmtHoras, horasRestantes, pct, quando, type Eco, type Produto, type TipoMaquina } from './eco';

const cat: TipoMaquina[] = [{ id: 'pao', nome: 'pão', precoDia: 8, cap: 20, desc: '' }, { id: 'media', nome: 'média', precoDia: 28, cap: 90, desc: '' }];
const prod = (x: Partial<Produto>): Produto => ({ id: 'p', nome: 'Loja', demanda: 10, crescimento: 0, receitaMil: 0.3, desde: 0, base: 10, maquinas: { pao: 1 }, rep: 60,
  demandaAgora: 10, capacidade: 20, erro: 0, utilizacao: 0.5, receitaDia: 100, custoDia: 8, serie: [],
  obs: true, cicloAtend: 0, cicloDem: 0, ...x });

describe('eco', () => {
  it('formata dinheiro e hora do jogo', () => {
    expect(brl(1234).replace(/\s/g, ' ')).toBe('R$ 1.234');
    expect(quando(11.5)).toBe('dia 12, 13h'); // dia de trabalho: 9h às 17h
    expect(horasRestantes(11.25)).toBe(6);
    expect([fmtHoras(5 / 60), fmtHoras(1), fmtHoras(1.5)]).toEqual(['5 min', '1h', '1h30']);
  });
  it('dá a dica mais urgente primeiro', () => {
    expect(dicaDe(prod({ maquinas: {} }), cat).tom).toBe('ruim');
    expect(dicaDe(prod({ erro: 0.3 }), cat).texto).toMatch(/30%/);
    expect(dicaDe(prod({ base: 15 }), cat).texto).toMatch(/pico/);
    expect(dicaDe(prod({ maquinas: { pao: 3 }, capacidade: 60, utilizacao: 0.15 }), cat).texto).toMatch(/Right-sizing/);
    expect(dicaDe(prod({ maquinas: { pao: 4 }, capacidade: 80, base: 30, utilizacao: 0.5 }), cat).texto).toMatch(/maior/);
  });
  it('conta os dias até o cheque especial', () => {
    const e = { caixa: 0, limite: -2000, custoDeVida: 25, cargoAtual: { nome: '', estrelas: 0, salario: 0 }, produtos: [] } as unknown as Eco;
    expect(diasAteQuebrar(e)).toBe(80);
    expect(diasAteQuebrar({ ...e, cargoAtual: { nome: '', estrelas: 0, salario: 1600 } })).toBeNull();
  });
  it('mede o SLO do ciclo', () => {
    expect(disponibilidade(prod({}))).toBeNull();
    expect(disponibilidade(prod({ cicloDem: 1000, cicloAtend: 995 }))).toBeCloseTo(0.995);
    expect(pct(0.995, 1)).toBe('99,5%');
  });
});
