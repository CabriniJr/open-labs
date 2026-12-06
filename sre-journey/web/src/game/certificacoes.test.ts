import { describe, expect, it } from 'vitest';
import { proximoPasso } from './certificacoes';
import type { CertInfo } from '../world';

const cert = (passos: Partial<CertInfo['passos'][0]>[], obtida = false): CertInfo => ({
  id: 'c', sigla: 'C', titulo: '', emissor: '', descricao: '', aura: 1, fases: [], obtida,
  passos: passos.map((p, i) => ({ id: `p${i}`, titulo: '', papel: 'desafio', estrelas: 0, aberta: false, ...p })),
});

describe('próximo passo da certificação', () => {
  it('o primeiro aberto e não feito', () => {
    expect(proximoPasso(cert([{ papel: 'aula', estrelas: 1, aberta: true }, { aberta: true }, { papel: 'prova' }]))?.id).toBe('p1');
  });
  it('prova feita fora do tempo: oferece refazer', () => {
    expect(proximoPasso(cert([{ papel: 'aula', estrelas: 1, aberta: true }, { estrelas: 3, aberta: true }, { papel: 'prova', estrelas: 2, aberta: true }]))?.id).toBe('p2');
  });
  it('certificado: nada a fazer', () => {
    expect(proximoPasso(cert([{ papel: 'aula', estrelas: 1, aberta: true }, { papel: 'prova', estrelas: 3, aberta: true }], true))).toBeUndefined();
  });
});
