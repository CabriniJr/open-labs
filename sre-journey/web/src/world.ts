// O mundo como a engine o vê. A UI nunca inventa estado: só desenha isto.
import { useSyncExternalStore } from 'react';

export type Proc = { pid: number; ppid?: number; name: string; args: string };
export type Socket = { port: number; pid?: number; proc?: string };
export type NodeState = { name: string; ip: string; up: boolean; procs: Proc[]; listen: number[]; sockets?: Socket[] | null; memMB: number; memMaxMB: number;
  /** ainda sem aba: a primeira vez nesta máquina é por `ssh` (engine/ssh.go) */ trancada?: boolean;
  /** a máquina como o que ela é: um container no Docker da sua máquina (lente Docker) */
  container?: string; imagem?: string; rede?: string; cpus?: number; tipo?: string };
export type Ev = { kind: string; node?: string; from?: string; port?: number; ok: boolean; text: string; t: number;
  /** cmd: o código de saída (-1 ou ausente: não se sabe) */ code?: number };
export type Objective = { id: string; texto: string; done: boolean; fala?: string; dica?: string };
export type Armadilha = { cmd?: string; saida?: string; fala: string[]; boa?: boolean };
export type Mentor = { intro: string[] | null; objetivos: Record<string, string> | null; eventos: Record<string, string> | null; perguntas: { pergunta: string; resposta: string[] }[] | null; armadilhas?: Armadilha[] };
export type LevelState = {
  id: string; ato: number; atoTitulo: string; ordem: number; titulo: string; briefing: string;
  nos: { nome: string; ip: string; tipo?: string }[]; objetivos: Objective[]; dicas: string[]; dicasTotal: number;
  completed: boolean; stars: number; startedAt: number; tempoMax: number; conclusao: string; desbloqueia: string; mentor: Mentor;
  coletaveis: string[] | null;
  viewport?: string;
  modo?: 'par';
  certificacao?: string;
  prova?: boolean;
  tutorial?: number;
  /** 'terminal': a fase é jogada só no terminal retrô (parte 1 do tutorial) */
  interface?: 'terminal';
  /** lentes das dimensões do cluster: nome → objetivo que destrava ('' = livre) */
  lentes?: Record<string, string>;
};
// O cluster como a API do Kubernetes devolve (ver engine/kube.go)
export type KubeObj = {
  kind: string; ns?: string; name: string; uid: string; owner?: string;
  labels?: Record<string, string>; selector?: Record<string, string>;
  status: string; ready: number; desired: number; restarts?: number;
  node?: string; ip?: string; ports?: number[]; image?: string; revision?: string; created: number;
};
export type KubeEvent = { type: string; reason: string; message: string; kind: string; ns: string; name: string; t: number };
/** uma requisição de verdade entre Pods, lida do log de acesso de quem recebeu */
export type KubeHop = { de?: string; deIP: string; para: string; ns: string; metodo: string; caminho: string; status: number; ms?: number; t: number };
export type KubeState = {
  up: boolean; fase: 'subindo' | 'pronto' | 'erro'; erro?: string; cluster: string; maquina: string;
  context: string; namespace: string; de?: string; objetos: KubeObj[]; eventos: KubeEvent[];
  trafego?: KubeHop[];
};
export type Snapshot = {
  type: 'state'; status: 'idle' | 'starting' | 'running' | 'error'; error?: string;
  level: LevelState | null; nodes: NodeState[]; gateway: string; memMaxMB: number;
  kube?: KubeState;
  /** a economia (game/eco.ts): caixa, cargo, prod; o tipo mora lá */
  eco?: unknown;
};
export type Snippet = { cmd: string; no?: string; saida?: string; nota?: string };
export type Pagina = { titulo: string; texto: string; snippets?: Snippet[]; marcao?: string; anotar?: string[]; demo?: Snippet[]; links?: { titulo: string; url: string }[]; figura?: string; legenda?: string; destaques?: Destaque[] };
export type Destaque = { linha: string; partes: { trecho: string; nota: string }[] };

/** Abre um link da doc oficial no navegador do sistema (a janela do jogo é uma webview). */
export function abrirLink(url: string) {
  fetch('/api/abrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
    .then((r) => { if (!r.ok) window.open(url, '_blank', 'noopener'); })
    .catch(() => window.open(url, '_blank', 'noopener'));
}
export type LevelInfo = { id: string; ato: number; atoTitulo: string; ordem: number; titulo: string; stars: number; unlocked: boolean; current: boolean; manual?: Pagina[]; temCola?: boolean; briefing?: string; objetivos?: string[]; tutorial?: number; pedido?: { de: string; texto: string }; projeto?: string; produz?: Componente; usa?: string[]; trava?: 'tutorial' | 'entrevista' | 'cargo' | 'anterior' | 'empresa'; viewport?: string; cluster?: boolean; prod?: boolean; modo?: 'par' | 'plantao'; capitulo?: string; chefao?: boolean; certificacao?: string; prova?: boolean; tempoMax?: number; interface?: 'terminal' };
/** Certificações: trilhas fora do tycoon (aula · desafio · prova). */
/** Gameloop (spec 2026-12-08): capítulo = cargo; domínio por habilidade. */
export type Capitulo = { id: string; titulo: string; ico: string; cargo: string; xpDe: number; xpAte: number; ensina: string };
export type Estagio = 0 | 1 | 2 | 3;
export type HabInfo = { id: string; nome: string; area: string; capitulo: string; estagio: Estagio; caixa: number; proxima?: number; ensinaEm?: string };
export type Progresso = { xp: number; capitulo: Capitulo; frac: number; capitulos: Capitulo[]; abertos: number; chefoes: Record<string, boolean>; chefao?: string; hab: HabInfo[]; vencidas: number; pagosHoje: number };
export type PlantaoInfo = { vencidas: number; pagosHoje: number; porDia: number; sugerido?: string; habilidades?: string[] };
export type PassoCert = { id: string; titulo: string; papel: 'aula' | 'desafio' | 'prova'; estrelas: number; aberta: boolean; tempoMax?: number };
export type CertInfo = { id: string; sigla: string; titulo: string; emissor: string; descricao: string; aura: number; habilita?: string[]; fases: string[]; passos: PassoCert[]; obtida: boolean; dia?: number };
export type Certificacoes = { certificacoes: CertInfo[]; aura: number };
/** Uma peça do kit: o que a fase deixa e o que você construiu. */
export type Componente = { id: string; titulo: string; descricao: string; no: string; caminho: string };
export type ItemDoKit = Componente & { de: string; quando: string; arquivos: Record<string, string> };
/** Um projeto da carreira: case real, área e cargo mínimo; os desafios moram nele. */
export type ProjetoInfo = { id: string; titulo: string; area: string; nivel: string; case: string; emBreve?: string[]; ferramentas?: string[]; pecas?: string[]; usa?: string[]; nivelIdx: number; aberto: boolean; fases: number };
export type ItemCola = { cmd: string; faz: string };
export type Colas = { pontos: number; gastos: number; preco: number; tem: Record<string, ItemCola[]>; aVenda: string[] };

const EMPTY: Snapshot = { type: 'state', status: 'idle', level: null, nodes: [], gateway: '', memMaxMB: 0 };

class World {
  snap: Snapshot = EMPTY;
  online = false;
  private subs = new Set<() => void>();
  private evSubs = new Set<(e: Ev) => void>();

  connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/world`);
    ws.onopen = () => { this.online = true; this.notify(); };
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.type === 'state') { this.snap = msg; this.notify(); }
      else if (msg.type === 'event') this.evSubs.forEach((f) => f(msg.event));
    };
    ws.onclose = () => { this.online = false; this.notify(); setTimeout(() => this.connect(), 1500); };
  }
  private notify() { this.subs.forEach((f) => f()); }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  onEvent(f: (e: Ev) => void) { this.evSubs.add(f); return () => { this.evSubs.delete(f); }; }
}

export const world = new World();
world.connect();

export function useWorld(): Snapshot {
  return useSyncExternalStore(world.subscribe, () => world.snap);
}
export function useOnline(): boolean {
  return useSyncExternalStore(world.subscribe, () => world.online);
}

export const api = {
  progresso: (): Promise<Progresso> => fetch('/api/progresso').then((r) => r.json()),
  plantao: (): Promise<PlantaoInfo> => fetch('/api/plantao').then((r) => r.json()),
  comecarPlantao: (): Promise<{ id: string; alerta: string }> => fetch('/api/plantao/comecar', { method: 'POST' })
    .then(async (r) => { if (!r.ok) throw new Error((await r.text()).trim()); return r.json(); }),
  sandbox: (como: 'ligar' | 'zerar' | 'desligar') => fetch(como === 'zerar' ? '/api/sandbox/zerar' : '/api/sandbox', { method: como === 'desligar' ? 'DELETE' : 'POST' })
    .then(async (r) => { if (!r.ok) throw new Error((await r.text()).trim() || r.statusText); }),
  levels: (): Promise<LevelInfo[]> => fetch('/api/levels').then((r) => r.json()),
  projetos: (): Promise<ProjetoInfo[]> => fetch('/api/projetos').then((r) => r.json()),
  certificacoes: (): Promise<Certificacoes> => fetch('/api/certificacoes').then((r) => r.json()),
  kit: (): Promise<ItemDoKit[]> => fetch('/api/kit').then((r) => r.json()).then((x) => x ?? []),
  start: async (id: string) => {
    const r = await fetch(`/api/levels/${id}/start`, { method: 'POST' });
    if (!r.ok) throw new Error(await r.text());
  },
  /** abre (fase) ou fecha ("") a aula: enquanto aberta, o relógio do jogo para */
  faculdade: (fase: string) => fetch('/api/faculdade', { method: 'POST', body: JSON.stringify({ fase }) }).catch(() => {}),
  colas: (): Promise<Colas> => fetch('/api/colas').then((r) => r.json()),
  comprarCola: async (id: string): Promise<Colas> => {
    const r = await fetch(`/api/colas/${id}`, { method: 'POST' });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  hint: async (): Promise<string> => {
    const r = await fetch('/api/hint', { method: 'POST' });
    if (!r.ok) throw new Error(await r.text());
    return (await r.json()).dica;
  },
  list: async (node: string, path: string): Promise<{ name: string; dir: boolean }[]> => {
    const r = await fetch(`/api/fs/list?node=${encodeURIComponent(node)}&path=${encodeURIComponent(path)}`);
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  read: async (node: string, path: string): Promise<string> => {
    const r = await fetch(`/api/fs/file?node=${encodeURIComponent(node)}&path=${encodeURIComponent(path)}`);
    if (!r.ok) throw new Error(await r.text());
    return r.text();
  },
  write: async (node: string, path: string, body: string) => {
    const r = await fetch(`/api/fs/file?node=${encodeURIComponent(node)}&path=${encodeURIComponent(path)}`, { method: 'PUT', body });
    if (!r.ok) throw new Error(await r.text());
  },
};
