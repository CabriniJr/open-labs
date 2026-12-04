import { describe, expect, it } from 'vitest';
import { FLOW_CICLO, MH, MW, W, calendario, deFerias, estadoDaSala, falaDe, montarCena, naPausa, quemEsta } from './cena';
import type { EmpresaInfo, Placar } from '../../game/empresa';

const placar = (o: Partial<Placar>): Placar => ({ time: 'pedidos', nome: 'Pedidos', devs: 3, sla: 99, visivel: false, toil: 12, deploys: 3, alerta: false, evento: false, ...o });
const info = (times: Placar[], peca?: { saude: number }): EmpresaInfo => ({
  empresa: { id: 'ifomi', nome: 'iFomi', porte: 'pequena', cargoMinimo: 'Júnior I', salario: 3400, orcamento: 200, recrutador: 'x', times: [], vagas: [] },
  dia: 0, ano: 1, mes: 1, diaDoMes: 1,
  placar: { orcamento: 200, custo: 0, adocao: {}, times },
  vagas: [{ id: 'observabilidade', titulo: 'Obs', custo: 180, fase: 'f', descricao: '', liberada: true, peca: peca ? { id: 'observabilidade', dia: 0, ...peca } : undefined }],
  ativos: [],
});
const lotada = (o: Partial<Placar> = {}) => info([placar({ devs: 14, ...o }), placar({ time: 'pagamentos', nome: 'Pagamentos', devs: 10 })]);

describe('cena da empresa', () => {
  it('problema sem observabilidade é fogo; com, é alerta', () => {
    expect(estadoDaSala(placar({ evento: true }))).toBe('fogo');
    expect(estadoDaSala(placar({ evento: true, alerta: true, visivel: true }))).toBe('alerta');
    expect(estadoDaSala(placar({}))).toBe('ok');
  });
  it('antes de qualquer empresa: a garagem, só você', () => {
    const c = montarCena(null, 0);
    expect(c.estagio).toBe('garagem');
    expect(c.minions.map((m) => m.papel)).toEqual(['voce']);
  });
  it('o salão da empresa pequena é fixo: 24 mesas, as que sobram ficam vazias', () => {
    const c = montarCena(info([placar({ devs: 9 }), placar({ time: 'pagamentos', devs: 5 })]), 0, 0);
    expect(c.estagio).toBe('pequena');
    expect(c.salas[0].mesas.length + c.salas[1].mesas.length + c.vazias.length).toBe(24);
    expect(Math.min(...c.salas[1].mesas.map((m) => m.x))).toBeGreaterThanOrEqual(Math.max(...c.salas[0].mesas.map((m) => m.x)));
  });
  it('o ecossistema: copa, command center com plantão, Marcão no corredor', () => {
    const c = montarCena(lotada(), 3, 10);
    expect(c.copa && c.command).toBeTruthy();
    expect(c.minions.filter((m) => m.papel === 'noc')).toHaveLength(2);
    expect(c.minions.some((m) => m.papel === 'marcao')).toBe(true);
  });
  it('o command center fica cego sem observabilidade e vermelho no fogo', () => {
    expect(montarCena(lotada(), 0).command!.teloes).toContain('cego');
    expect(montarCena(info([placar({ evento: true, alerta: true, visivel: true })], { saude: 100 }), 0).command!.teloes).toEqual(['alerta']);
    expect(montarCena(info([placar({})], { saude: 0 }), 0).command!.teloes).toEqual(['cego']);
  });
  it('férias: sorteadas por mês, a mesa fica com a placa', () => {
    expect(deFerias('pedidos-3', 5)).toBe(deFerias('pedidos-3', 20)); // mesmo mês, mesma resposta
    let algum = false;
    for (let dia = 0; dia < 30 * 12; dia += 30) { const c = montarCena(lotada(), 0, dia); algum ||= c.ferias.length > 0; expect(c.minions.filter((m) => m.papel === 'dev').length + c.ferias.length).toBe(24); }
    expect(algum).toBe(true);
  });
  it('pausa na copa: ninguém do time no fogo, e cabe no máximo 6', () => {
    for (let t = 0; t < 300; t += 5) {
      const c = montarCena(lotada({ evento: true }), t, 1);
      const naCopa = c.minions.filter((m) => m.fazendo === 'copa');
      expect(naCopa.length).toBeLessThanOrEqual(6);
      expect(naCopa.every((m) => m.time !== 'pedidos')).toBe(true);
    }
    expect([...Array(200).keys()].some((t) => naPausa('pagamentos-1', t * 5))).toBe(true);
  });
  it('ninguém sai da tela', () => {
    for (let t = 0; t < 60; t += 0.9) {
      const c = montarCena(lotada({ evento: true }), t, 1);
      expect(c.W).toBeLessThanOrEqual(W);
      for (const m of c.minions) { expect(m.x).toBeGreaterThanOrEqual(-4); expect(m.x + MW).toBeLessThanOrEqual(c.W + 4); expect(m.y + MH).toBeLessThanOrEqual(c.H); }
    }
  });
  it('o mouse acha o minion e a fala bate com o que ele faz', () => {
    const c = montarCena(info([placar({ evento: true })]), 0);
    const m = c.minions.find((x) => x.papel === 'dev' && x.sentado)!;
    expect(quemEsta(c, m.x + 3, m.y + 5)?.id).toBe(m.id);
    expect(falaDe(m, 0)).toMatch(/😱|🔥|🙏|😵/);
    const noc = c.minions.find((x) => x.papel === 'noc')!;
    expect(falaDe(noc, 0, c)).toMatch(/📺|🙈|☎️/); // cego
    expect(falaDe(montarCena(null, 0).minions[0], 0)).toBeTruthy();
  });
  it('flow state: um entra no flow por uns segundos e quem senta perto para pra olhar', () => {
    const c = montarCena(lotada(), FLOW_CICLO * 3 + 2, 1);
    const flow = c.minions.filter((m) => m.fazendo === 'flow');
    expect(flow).toHaveLength(1);
    const olhando = c.minions.filter((m) => m.fazendo === 'olhando');
    expect(olhando.length).toBeGreaterThan(0);
    expect(olhando.every((m) => m.olha === Math.sign(flow[0].x - m.x))).toBe(true);
    expect(montarCena(lotada(), FLOW_CICLO * 3 + 20, 1).minions.some((m) => m.fazendo === 'flow')).toBe(false);
    expect(falaDe(flow[0], 0)).toMatch(/🔥|⌨️|🚀/);
  });
  it('calendário', () => { expect(calendario(1, 3, 5)).toBe('Ano 1 · março · dia 5'); });
});
