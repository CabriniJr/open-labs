import { describe, expect, it } from 'vitest';
import { porArea, proximoPasso, rotuloEstagio } from './xp';
import type { HabInfo, Progresso } from '../world';

const h = (id: string, area: string, estagio: 0 | 1 | 2 | 3, capitulo = 'garagem'): HabInfo => ({ id, nome: id, area, capitulo, estagio, caixa: 0 });

describe('xp', () => {
  it('agrupa o domínio por área, na ordem em que a área aparece', () => {
    const g = porArea([h('a', 'linux', 3), h('b', 'rede', 1), h('c', 'linux', 0)]);
    expect(g.map((x) => x.area)).toEqual(['linux', 'rede']);
    expect(g[0].habs.map((x) => x.id)).toEqual(['a', 'c']);
  });
  it('próximo passo: revisão vencida antes de tudo; depois chefão com a barra cheia', () => {
    const base = { xp: 0, capitulo: { id: 'garagem' }, frac: 0.4, capitulos: [], abertos: 1, chefoes: {}, hab: [], vencidas: 0, pagosHoje: 0 } as unknown as Progresso;
    expect(proximoPasso({ ...base, vencidas: 2 }).tipo).toBe('plantao');
    expect(proximoPasso({ ...base, frac: 1, chefao: 'chefao-garagem' }).tipo).toBe('chefao');
    expect(proximoPasso({ ...base, frac: 1, chefao: 'chefao-garagem', chefoes: { garagem: true } }).tipo).toBe('promocao');
    expect(proximoPasso(base).tipo).toBe('fase');
  });
  it('rótulos dos estágios', () => {
    expect([0, 1, 2, 3].map((e) => rotuloEstagio(e as 0 | 1 | 2 | 3))).toEqual(['nova', 'vista', 'praticada', 'dominada']);
  });
});
