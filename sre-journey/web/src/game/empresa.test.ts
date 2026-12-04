import { describe, expect, it } from 'vitest';
import { conversas, daConversa, type MsgTims } from './empresa';

const m = (id: number, o: Partial<MsgTims>): MsgTims => ({ id, de: 'x', texto: 't', dia: 0, ...o });

describe('Tims', () => {
  const msgs = [m(1, { dm: 'Bruna' }), m(2, { canal: 'geral' }), m(3, { dm: 'Marcão' }), m(4, { canal: 'pedidos' }), m(5, { canal: 'geral' })];
  it('canais antes de DMs, mais recente primeiro', () => {
    expect(conversas(msgs).map((c) => c.chave)).toEqual(['#geral', '#pedidos', '@Marcão', '@Bruna']);
  });
  it('filtra a conversa', () => {
    expect(daConversa(msgs, '#geral').map((x) => x.id)).toEqual([2, 5]);
  });
});
