// A economia como a engine manda (engine/economia.go): caixa, cargo, prod na
// Nuvenzinha, entrevistas e o bad ending. Aqui só tipos, chamadas e as
// leituras que a UI faz (dicas de FinOps, formato de dinheiro).

export type Cargo = { nome: string; estrelas: number; salario: number; trilha?: 'especialista' | 'gestao' };
export type Incidente = {
  tipo: string; nome: string; sintoma: string; acao: string; acaoNome: string; desde: number;
  grande?: boolean; detectado: boolean; detectadoEm?: number; como?: 'alerta' | 'reclamação';
};
export type IncidenteFeito = { produto: string; nome: string; mttr: number; quem: string; grande?: boolean };
export type Ciclo = { inicio: number; noPrazo: number; atrasadas: number; incidentes: IncidenteFeito[] | null };
export type Avaliacao = { dia: number; nota: number; motivos: string[] | null; resultado?: string };
/** as três ações de incidente: o jogador escolhe pelo sintoma */
export const ACOES = [
  { id: 'rollback', nome: '⏪ Rollback do deploy' },
  { id: 'reiniciar', nome: '🔄 Reiniciar as máquinas' },
  { id: 'circuit', nome: '🔌 Ligar o circuit breaker' },
] as const;
export type TipoMaquina = { id: string; nome: string; precoDia: number; cap: number; spot?: boolean; desc: string };
export type Ponto = { d: number; dem: number; cap: number };
export type Produto = {
  id: string; nome: string; demanda: number; crescimento: number; receitaMil: number; desde: number; base: number;
  maquinas: Record<string, number>; reserva?: Record<string, number>; reservaAte?: number; rep: number;
  evento?: string; eventoAte?: number; eventoX?: number; slo?: number;
  obs: boolean; plantonista?: boolean; incidente?: Incidente; cicloAtend: number; cicloDem: number;
  demandaAgora: number; capacidade: number; erro: number; utilizacao: number; receitaDia: number; custoDia: number; serie: Ponto[] | null;
};
export type Lanc = { dia: number; texto: string; valor: number };
export type Entrega = { fase: string; valor: number; total: number; jaPago: number; base: number; qualidade: number; prazo: number; dias: number; prazoDias: number; estrelas: number; prod?: string };
export type Fim = { dia: number; titulo: string; texto: string };
export type Questao = { texto: string; opcoes: string[] };
export type Entrevista = { tipo: 'externa' | 'pdi'; precisa: number; risco?: boolean; para: number; empresa: string; recrutador: string; perguntas: Questao[] };
export type Resultado = { passou: boolean; acertos: number; total: number; cargo: string; salario: number; certas: number[]; feedbacks: string[]; fala: string; demitido?: boolean };
export type Eco = {
  caixa: number; dia: number; cargo: number; produtos: Produto[] | null; extrato: Lanc[] | null; pago: Record<string, number>;
  ultima?: Entrega; fim?: Fim; esperaAte?: number; entrevista?: Entrevista; partidas: number; correndo: boolean;
  estrelas: number; cargoAtual: Cargo; proximo?: Cargo; elegivel: boolean; catalogo: TipoMaquina[];
  limite: number; custoDeVida: number; contasMes: number; contas?: boolean; horasDia: number; segundosPorHora: number; horasRestantes: number;
  empresa?: string; advertencias: number; trilha?: string; ultimaPromocao: number; ciclo: Ciclo; avaliacao?: Avaliacao;
  capacidades?: Record<string, boolean>;
  pdi: boolean; porquePDI?: string; precisaTrilha: boolean; previa?: Avaliacao; bots: number;
  obsLiberada: boolean; obsPreco: number; cargos: Cargo[];
};

async function post<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/eco/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
export const ecoApi = {
  maquinas: (produto: string, tipo: string, delta: number) => post('maquinas', { produto, tipo, delta }),
  reservar: (produto: string) => post('reservar', { produto }),
  entrevista: (tipo: 'externa' | 'pdi') => post<Entrevista>('entrevista', { tipo }),
  trilha: (trilha: 'especialista' | 'gestao') => post('trilha', { trilha }),
  obs: (produto: string, on: boolean) => post('obs', { produto, on }),
  plantonista: (produto: string, on: boolean) => post('plantonista', { produto, on }),
  resolver: (produto: string, acao: string) => post('resolver', { produto, acao }),
  responder: (respostas: number[]) => post<Resultado>('entrevista/responder', { respostas }),
  recomecar: () => post('recomecar'),
};

export function brl(v: number, centavos = false): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: centavos ? 2 : 0, minimumFractionDigits: centavos ? 2 : 0 });
}

/** o dia de jogo são 8 horas de trabalho, das 9h às 17h: dia 12, 14h */
export function quando(dia: number): string {
  const h = 9 + Math.floor((dia - Math.floor(dia)) * 8);
  return `dia ${Math.floor(dia) + 1}, ${String(h).padStart(2, '0')}h`;
}

/** horas de trabalho que sobram hoje */
export const horasRestantes = (dia: number) => 8 * (1 - (dia - Math.floor(dia)));

/** 5 min, 1h, 1h30 */
export function fmtHoras(h: number): string {
  const m = Math.round(h * 60);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m / 60}h`;
}

export const lucroDia = (p: Produto) => p.receitaDia - p.custoDia;

/** quantos dias até estourar o cheque especial, no ritmo de agora (null: não estoura) */
export function diasAteQuebrar(e: Eco): number | null {
  // especialista: a empresa paga a fatura, só a receita conta
  const paga = !(e.trilha === 'especialista' && e.cargo > 0);
  const prod = (e.produtos ?? []).reduce((a, p) => a + (paga ? lucroDia(p) : p.receitaDia), 0);
  const salario = e.cargoAtual.salario / 30;
  const fluxo = prod + salario - e.custoDeVida - (e.contasMes ?? 0) / 30;
  if (fluxo >= 0) return null;
  return Math.max(0, (e.caixa - e.limite) / -fluxo);
}

export type Dica = { tom: 'ruim' | 'aviso' | 'bom'; texto: string };

/** o conselho de FinOps/SRE para um produto, do mais urgente ao elogio */
export function dicaDe(p: Produto, catalogo: TipoMaquina[]): Dica {
  const maqs = Object.values(p.maquinas).reduce((a, n) => a + n, 0);
  if (maqs === 0) return { tom: 'ruim', texto: 'Nada ligado: o produto está fora do ar e a reputação vai derreter. Liga pelo menos uma máquina.' };
  if (p.erro > 0.02) return { tom: 'ruim', texto: `Perdendo ${Math.round(p.erro * 100)}% dos pedidos: falta capacidade. Cada pedido perdido é dinheiro e reputação.` };
  const picoCap = p.capacidade / (p.base * 1.65 * (p.eventoAte ? p.eventoX ?? 1 : 1));
  if (picoCap < 1) return { tom: 'aviso', texto: 'Aguenta agora, mas não o pico da noite. Sobe capacidade antes que o pessoal chegue do trabalho.' };
  if (p.utilizacao < 0.3 && maqs > 1) return { tom: 'aviso', texto: `Utilização de ${Math.round(p.utilizacao * 100)}%: você está pagando máquina parada. Right-sizing: desliga uma ou troca por menor.` };
  const media = catalogo.find((t) => t.id === 'media'), pao = catalogo.find((t) => t.id === 'pao');
  if (media && pao && (p.maquinas.pao ?? 0) >= 4) return { tom: 'aviso', texto: `${p.maquinas.pao} micros custam ${brl(p.maquinas.pao * pao.precoDia)}/dia; uma média faz ${media.cap} req/s por ${brl(media.precoDia)}. Máquina maior sai mais barata por pedido.` };
  if (!p.reservaAte && maqs >= 2 && p.rep > 70) return { tom: 'bom', texto: 'Carga estável e reputação boa: reservar 30 dias corta 35% da base. Spot (xepa) pode cobrir o pico, se aguentar sumir.' };
  return { tom: 'bom', texto: 'No ponto: atende o pico sem pagar demais. É isso que o FinOps chama de unit economics saudável.' };
}

/** disponibilidade do ciclo (null: ninguém pediu nada ainda) */
export function disponibilidade(p: Produto): number | null {
  return p.cicloDem > 0.5 ? p.cicloAtend / p.cicloDem : null;
}

/** bots escalados em todos os produtos */
export const botsEmUso = (e: Eco) => (e.produtos ?? []).filter((p) => p.plantonista).length;

/** % com vírgula: 99,5% */
export const pct = (x: number, casas = 1) => (x * 100).toFixed(casas).replace('.', ',') + '%';
