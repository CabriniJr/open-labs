// O tycoon de plataforma do lado da UI: os tipos do que a engine manda
// (eco.plataforma e /api/empresa) e as chamadas.
export type AcaoTims = { id: string; titulo: string; explica?: string };
export type MsgTims = { id: number; canal?: string; dm?: string; de: string; texto: string; dia: number; acoes?: AcaoTims[]; feita?: string };
export type Peca = { id: string; dia: number; saude: number; times?: string[]; extra?: number };
export type EventoAtivo = { id: string; time?: string; sla?: number; toil?: number; fimDia?: number; escolha?: boolean };
export type EstadoEmpresa = { empresa?: string; diaEntrada: number; pecas: Peca[] | null; ativos: EventoAtivo[] | null; feitos: string[] | null; tims: MsgTims[] | null; lidas: number; ofertas?: string[] };

export type TimeSpec = { id: string; nome: string; devs: number; apps: string[] };
export type VagaInfo = { id: string; titulo: string; custo: number; fase: string; descricao: string; liberada: boolean; peca?: Peca };
export type Placar = { time: string; nome: string; devs: number; sla: number; visivel: boolean; toil: number; deploys: number; alerta: boolean; evento: boolean };
export type EmpresaInfo = {
  empresa: { id: string; nome: string; porte?: 'pequena' | 'media' | 'multinacional'; cargoMinimo: string; salario: number; orcamento: number; recrutador: string; papelDeParede?: string; times: TimeSpec[]; vagas: unknown[] };
  dia: number; ano: number; mes: number; diaDoMes: number;
  placar: { orcamento: number; custo: number; adocao: Record<string, number>; times: Placar[] };
  vagas: VagaInfo[]; ativos: EventoAtivo[] | null;
};

async function post(url: string): Promise<void> {
  const r = await fetch(url, { method: 'POST' });
  if (!r.ok) throw new Error(await r.text());
}

export const empresaApi = {
  info: (): Promise<EmpresaInfo | null> => fetch('/api/empresa').then((r) => r.json()),
  aceitar: (id: string) => post(`/api/empresa/aceitar/${id}`),
  colocar: (vaga: string) => post(`/api/empresa/pecas/${vaga}`),
  escolher: (evento: string, opcao: string) => post(`/api/empresa/eventos/${evento}/${opcao}`),
  lidas: (ate: number) => fetch('/api/tims/lidas', { method: 'POST', body: JSON.stringify({ ate }) }).catch(() => {}),
  /** executa o botão de uma mensagem do Tims */
  acao: (id: string) => {
    const [tipo, a, b] = id.split(':');
    if (tipo === 'aceitar') return empresaApi.aceitar(a);
    if (tipo === 'evento') return empresaApi.escolher(a, b);
    return Promise.reject(new Error(`ação desconhecida: ${id}`));
  },
};

/** as conversas do Tims: canais (#) primeiro, depois DMs */
export function conversas(msgs: MsgTims[]): { chave: string; nome: string; dm: boolean; ultima: number }[] {
  const m = new Map<string, { chave: string; nome: string; dm: boolean; ultima: number }>();
  for (const x of msgs) {
    const chave = x.canal ? `#${x.canal}` : `@${x.dm}`;
    m.set(chave, { chave, nome: x.canal ? `# ${x.canal}` : x.dm!, dm: !x.canal, ultima: x.id });
  }
  return [...m.values()].sort((a, b) => Number(a.dm) - Number(b.dm) || b.ultima - a.ultima);
}

export function daConversa(msgs: MsgTims[], chave: string): MsgTims[] {
  return msgs.filter((x) => (x.canal ? `#${x.canal}` : `@${x.dm}`) === chave);
}
