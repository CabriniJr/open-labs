import { describe, expect, it } from 'vitest';
import { LICAO, licaoDoSintoma } from './licoes';

describe('lições do Marcão', () => {
  it('acha a lição pelo sintoma que a engine manda', () => {
    expect(licaoDoSintoma('uma parte dos pedidos está voltando 500')).toBe(LICAO.bug);
    expect(licaoDoSintoma('a capacidade derrete com o passar das horas')).toBe(LICAO.memoria);
    expect(licaoDoSintoma('metade das vendas não fecha e a reputação escorre')).toBe(LICAO.dependencia);
    expect(licaoDoSintoma('nada a ver')).toBeNull();
  });
});
