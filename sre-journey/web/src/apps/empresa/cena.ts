// A cena da empresa, sem desenho: onde fica cada sala, cada mesa e cada
// minion, e o que cada um está fazendo. Puro e testado; o pixel.ts só pinta.
//
// É gamificação pura: o jogador não controla nada daqui. O salão é fixo (as
// mesas estão no lugar e a empresa enche elas), e em volta vive um
// ecossistema: a copa onde o pessoal faz pausa e fofoca, o command center
// fechado (que fica cego sem observabilidade), gente conversando no corredor
// e gente saindo de férias. Antes de qualquer empresa, a garagem: você
// sozinho, o PC e um rack improvisado.
import type { EmpresaInfo, Placar } from '../../game/empresa';

export const W = 320; // largura máxima da arte
export const CANTO_W = 64, CANTO_H = 40;
export const MW = 8, MH = 12; // um minion
const CEL_W = 12, CEL_H = 18; // uma mesa
const TOPO = 22, MARGEM = 6;

export type EstadoSala = 'ok' | 'fogo' | 'alerta';
export type Estagio = 'garagem' | 'pequena' | 'media' | 'multinacional';
export type Papel = 'dev' | 'pm' | 'design' | 'estag' | 'ops' | 'marcao' | 'noc' | 'ferias' | 'voce';
export type Fazendo = 'mesa' | 'anda' | 'copa' | 'papo' | 'console' | 'flow' | 'olhando';
export type Minion = {
  id: string; nome: string; papel: Papel; time?: string; estado: EstadoSala; fazendo: Fazendo;
  x: number; y: number; sentado: boolean; anda: boolean;
  cor: number; cabelo: number; acessorio: 'nada' | 'fone' | 'bone' | 'oculos';
  olha?: -1 | 0 | 1; // olhando para quem está no flow (esquerda, frente, direita)
};
export type Caixa = { x: number; y: number; w: number; h: number };
export type Sala = Caixa & { time: string; nome: string; estado: EstadoSala; cego: boolean; mesas: { x: number; y: number }[] };
export type Rack = { vaga: string; titulo: string; x: number; y: number; estado: 'vazio' | 'ok' | 'quebrado' };
/** o que as telas do command center mostram */
export type Telao = 'cego' | EstadoSala;
export type Cena = {
  W: number; H: number; estagio: Estagio;
  salao?: Caixa; servidor?: Caixa; copa?: Caixa; command?: Caixa & { teloes: Telao[] }; garagem?: Caixa;
  /** o seu canto (64×40): onde ficam os itens da loja; na empresa é uma salinha sua */
  canto?: Caixa;
  salas: Sala[]; racks: Rack[]; vazias: { x: number; y: number }[]; ferias: { x: number; y: number }[];
  corredorY: number; minions: Minion[];
};

const NOMES = ['Léo', 'Ana', 'Bia', 'Caio', 'Duda', 'Enzo', 'Fê', 'Gabi', 'Hugo', 'Iara', 'Juca', 'Kaká', 'Lia', 'Malu', 'Nina', 'Otto', 'Pri', 'Rafa', 'Sofi', 'Téo', 'Vivi', 'Yuri', 'Zeca', 'Lulu'];

/** os salões, fixos como num tycoon: as mesas estão lá, a empresa enche */
export const SALOES: Record<Exclude<Estagio, 'garagem'>, { cols: number; rows: number }> = {
  pequena: { cols: 6, rows: 4 },        // um andar: 24 mesas
  media: { cols: 10, rows: 4 },         // um prédio (o andar dos devs)
  multinacional: { cols: 10, rows: 4 }, // um dos núcleos
};

export function estadoDaSala(p: Placar): EstadoSala {
  if (p.alerta) return 'alerta'; // tem problema e o time ficou sabendo: está agindo
  if (p.evento) return 'fogo';   // tem problema e ninguém vê
  return 'ok';
}

/** um número estável a partir de um texto (a cara de cada minion não muda) */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function aparencia(id: string) {
  const h = hash(id);
  const ac = ['nada', 'nada', 'fone', 'bone', 'oculos'] as const;
  return { cor: h % 8, cabelo: (h >> 3) % 6, acessorio: ac[(h >> 6) % ac.length], nome: NOMES[(h >> 9) % NOMES.length] };
}

function gente(id: string, papel: Papel, x: number, y: number, fazendo: Fazendo, o: Partial<Minion> = {}): Minion {
  const ap = aparencia(id);
  return { id, ...ap, papel, estado: 'ok', fazendo, x: Math.round(x), y: Math.round(y), sentado: fazendo === 'mesa' || fazendo === 'console', anda: fazendo === 'anda', ...o };
}

/** de férias neste mês de jogo? (uns 10% do time, sorteado por mês) */
export const deFerias = (id: string, dia: number) => hash(`${id}:${Math.floor(dia / 30)}`) % 10 === 0;
/** fazendo pausa na copa agora? (troca a cada ~25 s) */
export const naPausa = (id: string, t: number) => hash(`${id}:${Math.floor((t + (hash(id) % 25)) / 25)}`) % 6 === 0;

export function montarCena(info: EmpresaInfo | null, t: number, dia = 0): Cena {
  if (!info) return garagem(t);
  const porte = (info.empresa.porte ?? 'pequena') as Exclude<Estagio, 'garagem'>;
  const times = info.placar.times;
  const { cols, rows } = SALOES[porte];
  const servW = Math.max(28, 12 + info.vagas.length * 16);
  const salao = { x: MARGEM, y: TOPO, w: cols * CEL_W + 10 + servW, h: rows * CEL_H + 14 };
  const todas = Array.from({ length: cols * rows }, (_, k) => ({ x: salao.x + 5 + Math.floor(k / rows) * CEL_W, y: salao.y + 8 + (k % rows) * CEL_H }));
  // cada time em colunas inteiras, se couber (as mesas vazias do bloco são as vagas dele)
  const colsDe = times.map((p) => Math.max(1, Math.ceil(p.devs / rows)));
  const blocos = colsDe.reduce((a, n) => a + n, 0) <= cols;
  let usadas = 0;
  const livres = new Set(todas.map((_, k) => k));
  const salas: Sala[] = times.map((p, i) => {
    const ini = blocos ? colsDe.slice(0, i).reduce((a, n) => a + n, 0) * rows : usadas;
    const mesas = todas.slice(ini, Math.min(todas.length, ini + p.devs));
    for (let k = ini; k < ini + mesas.length; k++) livres.delete(k);
    usadas = ini + mesas.length;
    const xs = mesas.map((m) => m.x);
    const x0 = (xs.length ? Math.min(...xs) : salao.x + 5) - 2;
    const x1 = blocos ? salao.x + 5 + (ini / rows + colsDe[i]) * CEL_W - 1 : (xs.length ? Math.max(...xs) : x0) + CEL_W;
    return { time: p.time, nome: p.nome, x: x0, y: salao.y, w: x1 - x0, h: salao.h, estado: estadoDaSala(p), cego: !p.visivel, mesas };
  });
  const vazias = todas.filter((_, k) => livres.has(k));
  const servidor = { x: salao.x + salao.w - servW, y: salao.y, w: servW, h: salao.h };
  const racks: Rack[] = info.vagas.map((v, i) => ({
    vaga: v.id, titulo: v.titulo, x: servidor.x + 8 + i * 16, y: servidor.y + 10,
    estado: !v.peca ? 'vazio' : v.peca.saude > 0 ? 'ok' : 'quebrado',
  }));
  // embaixo do corredor: a copa (esquerda) e o command center fechado (direita)
  const corredorY = salao.y + salao.h + 8;
  const y2 = corredorY + 32; // o corredor, e embaixo as etiquetas das salas
  const largura = Math.max(salao.x + salao.w + MARGEM, MARGEM + 70 + 12 + CANTO_W + 12 + 84 + MARGEM);
  const copa = { x: MARGEM, y: y2, w: 70, h: 42 };
  const olho = info.vagas.find((v) => v.id === 'observabilidade')?.peca;
  const teloes: Telao[] = salas.map((s) => (!olho || olho.saude <= 0 ? 'cego' : s.estado));
  const command = { x: largura - MARGEM - 84, y: y2, w: 84, h: 42, teloes: teloes.length ? teloes : (['cego'] as Telao[]) };
  // entre a copa e o command center: o seu canto, com a sua mesa
  const canto = { x: Math.round((copa.x + copa.w + command.x - CANTO_W) / 2), y: y2 + 1, w: CANTO_W, h: CANTO_H };

  const minions: Minion[] = [];
  const ferias: { x: number; y: number }[] = [];
  const naCopa: Minion[] = [];
  salas.forEach((s) => s.mesas.forEach((m, k) => {
    const id = `${s.time}-${k}`;
    if (deFerias(id, dia)) { ferias.push(m); return; }
    // no fogo ninguém faz pausa; de boa, quem está em pausa vai pra copa (cabem 6)
    if (s.estado === 'ok' && naPausa(id, t) && naCopa.length < 6) {
      const lugar = LUGARES_COPA[naCopa.length];
      const g = gente(id, 'dev', copa.x + lugar[0], copa.y + lugar[1], 'copa', { time: s.time });
      naCopa.push(g); minions.push(g); return;
    }
    minions.push(devNaMesa(s, m, k, t));
  }));
  flowState(minions, t);
  // o command center: dois de plantão, olhando os telões
  minions.push(gente('voce', 'voce', canto.x + MESA_CANTO.x + 2, canto.y + MESA_CANTO.y, 'mesa', { nome: 'Você' }));
  minions.push(gente('noc-0', 'noc', command.x + 22, command.y + 22, 'console'), gente('noc-1', 'noc', command.x + 52, command.y + 22, 'console'));
  // o corredor: mais gente, mais circulação. O Marcão de café na mão. Quem
  // saiu de férias neste mês passa de mala nos primeiros dias.
  const total = times.reduce((a, p) => a + p.devs, 0);
  const andantes: Papel[] = ['marcao', ...Array.from({ length: 1 + Math.floor(total / 5) }, (_, k) => (['pm', 'design', 'estag', 'ops'] as Papel[])[k % 4])];
  andantes.forEach((papel, k) => minions.push(noCorredor(papel, k, corredorY, t, largura)));
  if (ferias.length && dia % 30 < 3) {
    const quem = `${salas.find((s) => s.mesas.includes(ferias[0]))?.time}-ferias`;
    const p = (t * 7) % (largura - 16); // vai da direita até a porta, de mala
    minions.push(gente(quem, 'ferias', largura - 8 - MW - p + 4, corredorY + 2, 'anda'));
  }
  return { W: largura, H: y2 + 42 + 8, estagio: porte, salao, servidor, copa, command, canto, salas, racks, vazias, ferias, corredorY, minions };
}

// lugares na copa: 4 em volta da mesa, 2 de pé na máquina de café
/** a sua mesa dentro do canto da empresa */
export const MESA_CANTO = { x: 26, y: 2 };

const LUGARES_COPA: [number, number][] = [[14, 20], [30, 20], [14, 30], [30, 30], [52, 8], [60, 8]];

/** de vez em quando alguém entra em flow: fogo na cabeça, gritando e
 * esmurrando o teclado por uns segundos. Quem senta perto para pra olhar. */
export const FLOW_CICLO = 35, FLOW_DURA = 7;
export function flowState(minions: Minion[], t: number) {
  if (t % FLOW_CICLO >= FLOW_DURA) return;
  const sentados = minions.filter((m) => m.papel === 'dev' && m.fazendo === 'mesa' && m.estado === 'ok');
  if (!sentados.length) return;
  const eleito = sentados[hash(`flow:${Math.floor(t / FLOW_CICLO)}`) % sentados.length];
  eleito.fazendo = 'flow';
  for (const m of sentados) {
    if (m === eleito || Math.abs(m.x - eleito.x) > 30 || Math.abs(m.y - eleito.y) > 22) continue;
    m.fazendo = 'olhando';
    m.olha = m.x < eleito.x ? 1 : m.x > eleito.x ? -1 : 0;
  }
}

function devNaMesa(s: Sala, m: { x: number; y: number }, k: number, t: number): Minion {
  const id = `${s.time}-${k}`;
  // no fogo, metade levanta e corre de um lado pro outro
  const fase = ((t + k * 3.1) % 2.4) / 2.4;
  if (s.estado === 'fogo' && k % 2 === 0) {
    const amp = Math.min(14, (s.w - MW) / 2 - 2);
    const cx = Math.max(s.x + 1, Math.min(s.x + s.w - MW - 1, Math.round(m.x + 2 + Math.sin(fase * Math.PI * 2) * amp)));
    return gente(id, 'dev', cx, m.y + 4, 'anda', { time: s.time, estado: s.estado });
  }
  return gente(id, 'dev', m.x + 2, m.y, 'mesa', { time: s.time, estado: s.estado });
}

function noCorredor(papel: Papel, k: number, y0: number, t: number, W: number): Minion {
  const id = `${papel}-${k}`;
  const ida = Math.max(20, W - 40);
  // de tempos em tempos, um par para no meio do corredor pra trocar uma ideia
  const par = Math.floor(k / 2), papo = papel !== 'marcao' && k > 0 && Math.floor(t / 8 + par) % 3 === 0;
  if (papo) return gente(id, papel, 20 + ((par * 53) % (ida - 20)) + (k % 2) * 10, y0 + 2, 'papo', { nome: aparencia(id).nome });
  const vel = 9 + (hash(id) % 7);
  const p = (t * vel + (hash(id) % ida) * 2) % (ida * 2);
  const parado = papel === 'marcao' && Math.floor(t / 6) % 3 === 0; // ele para pra tomar café
  return gente(id, papel, 14 + (p < ida ? p : ida * 2 - p), y0 + (k % 2) * 4, parado ? 'papo' : 'anda', { nome: papel === 'marcao' ? 'Marcão' : aparencia(id).nome });
}

/** antes de qualquer empresa: você, o PC e o rack improvisado */
function garagem(t: number): Cena {
  const g = { x: MARGEM, y: 10, w: 150, h: 70 };
  const voce = gente('voce', 'voce', g.x + 34, g.y + 30, 'mesa', { nome: 'Você' });
  void t;
  // na garagem o canto é o lado da bancada: o que você compra vai para lá
  const canto = { x: g.x + 4, y: g.y + 26, w: CANTO_W, h: CANTO_H };
  return { W: g.x + g.w + MARGEM, H: g.y + g.h + 10, estagio: "garagem", garagem: g, canto, salas: [], racks: [], vazias: [], ferias: [], corredorY: g.y + g.h, minions: [voce] };
}

/** quem está debaixo do mouse (coordenadas da arte); o da frente ganha */
export function quemEsta(c: Cena, x: number, y: number): Minion | null {
  let achou: Minion | null = null;
  for (const m of c.minions) if (x >= m.x - 1 && x < m.x + MW + 1 && y >= m.y - 1 && y < m.y + MH + 1 && (!achou || m.y >= achou.y)) achou = m;
  return achou;
}

const FALAS: Record<string, string[]> = {
  fogo: ['😱 tá tudo pegando fogo', '🔥 reiniciei 3 vezes já', '🙏 alguém sabe o que é isso?', '😵 os logs não dizem nada'],
  alerta: ['🔔 vi o alerta, tô nisso', '📈 a fila passou de 100', '🛠️ já sei onde é', '✅ o painel mostrou na hora'],
  flow: ['🔥 SAI DA FRENTE QUE EU TÔ NO FLOW', '⌨️ AAAAAAAAA', '🚀 TRÊS PRS EM DEZ MINUTOS'],
  olhando: ['😮 ele tá no flow…', '👀 não fala com ele agora', '🍿 olha isso'],
  dev: ['☕ só mais um café', '🚀 deploy saindo', '🐛 achei o bug!', '🎧 modo foco', '🤔 isso roda na minha máquina', '📦 subi a imagem nova'],
  copa: ['☕ viu o deploy de ontem?', '🍪 quem trouxe bolo?', '🗣️ fofoca do 1:1', '😂 o estagiário apagou a pasta de novo', '🍕 sexta tem pizza?'],
  papo: ['🗣️ …e aí o pod morreu', '🤝 bora parear depois?', '😂 não acredito', '📅 tá livre às 15h?'],
  pm: ['📅 tem 5 min?', '📊 cadê o roadmap?', '🙋 alinhamento às 15h'],
  design: ['🎨 mais 2px pra esquerda', '🖌️ o botão tá roxo?'],
  estag: ['😅 apaguei a pasta errada', '📚 aprendendo kubectl', '🍕 tem pizza?'],
  ops: ['🔌 quem desligou isso?', '🧯 tudo verde por aqui'],
  marcao: ['🧔 você de novo por aqui?', '☕ café é infraestrutura crítica', '🧔 já pôs observabilidade? então.', '🧔 tô de olho, hein'],
  noc_cego: ['📺 sem dados. como sempre.', '🙈 a gente fica olhando tela preta', '☎️ fico sabendo pelo cliente'],
  noc_ok: ['📈 tudo verde no telão', '🍿 plantão tranquilo hoje'],
  noc_fogo: ['🚨 o telão ficou vermelho!', '📟 já acionei o time'],
  ferias: ['🏖️ fui! não me liguem', '🧳 volto daqui 15 dias', '🌴 o pager fica com vocês'],
  voce: ['🧑‍💻 um dia isso vira empresa', '🍜 miojo e kubectl', '🔌 esse rack esquenta o quarto todo', '📚 primeiro na máquina, depois o resto'],
};

/** o que o minion fala quando você passa o mouse (cena: para o command center) */
export function falaDe(m: Minion, vez: number, cena?: Cena): string {
  let chave: string = m.papel;
  if (m.papel === 'dev') chave = m.estado !== 'ok' ? m.estado : m.fazendo === 'copa' || m.fazendo === 'flow' || m.fazendo === 'olhando' ? m.fazendo : 'dev';
  else if (m.papel === 'noc') { const tl = cena?.command?.teloes ?? ['cego']; chave = tl.includes('cego') ? 'noc_cego' : tl.some((x) => x !== 'ok') ? 'noc_fogo' : 'noc_ok'; }
  else if (m.fazendo === 'papo' && m.papel !== 'marcao') chave = 'papo';
  const lista = FALAS[chave];
  return lista[(hash(m.id) + vez) % lista.length];
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "Ano 1 · março · dia 5" */
export const calendario = (ano: number, mes: number, dia: number) => `Ano ${ano} · ${MESES[(mes - 1) % 12]} · dia ${dia}`;
export const NOME_ESTAGIO: Record<Estagio, string> = { garagem: '🏚️ garagem', pequena: '🏢 empresa pequena · um andar', media: '🏬 empresa média · um prédio', multinacional: '🌎 multinacional · vários núcleos' };
