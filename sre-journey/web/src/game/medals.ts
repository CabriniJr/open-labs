// Conquistas e coletáveis. As regras ficam no cliente (brain.ts) e a engine só
// guarda o que foi ganho em ~/.sre-journey/conquistas.json. As roupas do
// Marcão são os coletáveis: cada uma sai de uma conquista.
import { useSyncExternalStore } from 'react';
import type { CanecaId, ChapeuId, OutfitId } from '../buddy/store';

export type Medal = {
  id: string; nome: string; desc: string; glyph: string; tier: 'bronze' | 'prata' | 'ouro';
  secreta?: boolean; roupa?: OutfitId; futura?: string;
};

export const MEDALS: Medal[] = [
  { id: 'primeiro-boot', nome: 'Primeiro boot', desc: 'Concluiu "Olá, máquina".', glyph: '>_', tier: 'bronze' },
  { id: 'primeiro-servico', nome: 'Hello, porta', desc: 'Pôs o primeiro serviço no ar e provou de outra máquina.', glyph: ':8080', tier: 'bronze' },
  { id: 'sem-rodinhas', nome: 'Sem rodinhas', desc: 'Concluiu uma fase sem pedir dica.', glyph: 'no?', tier: 'prata' },
  { id: 'tres-estrelas', nome: 'Perfeccionista', desc: 'Três estrelas numa fase.', glyph: '★★★', tier: 'prata' },
  { id: 'speedrun', nome: 'Deploy relâmpago', desc: 'Concluiu em menos da metade do tempo da estrela.', glyph: '⚡', tier: 'prata' },
  { id: 'rtfm', nome: 'RTFM', desc: 'Abriu o man. Raro na natureza.', glyph: 'man', tier: 'bronze' },
  { id: 'porta-errada', nome: 'Batendo na porta errada', desc: 'Tomou cinco conexões recusadas numa fase.', glyph: 'RST', tier: 'bronze', secreta: true },
  { id: 'sudo-a-toa', nome: 'Sudo à toa', desc: 'Usou sudo sendo root.', glyph: 'sudo', tier: 'bronze', secreta: true },
  { id: 'prisioneiro-vim', nome: 'Prisioneiro do Vim', desc: 'Entrou no vim. Saiu? Ninguém sabe.', glyph: ':q!', tier: 'bronze', secreta: true },
  { id: 'marretada', nome: 'Marretada', desc: 'Matou um processo com kill -9.', glyph: '-9', tier: 'bronze', secreta: true },
  { id: 'copia-e-cola', nome: 'Ctrl+C, Ctrl+V', desc: 'Colou vários comandos de uma vez. O Marcão viu.', glyph: '^V', tier: 'bronze', secreta: true },
  { id: 'pausa-pro-cafe', nome: 'Pausa pro café', desc: 'Irritou o Marcão até ele largar tudo e ir tomar café.', glyph: 'BRB', tier: 'prata', secreta: true },
  { id: 'auditado', nome: 'Auditado e absolvido', desc: 'Fase sem nenhum erro, sem dica e em um terço do tempo. Ele achou que você estava roubando.', glyph: '🔍', tier: 'ouro', secreta: true },
  { id: 'pegando-fogo', nome: 'Pegando fogo', desc: 'Dez acertos seguidos no terminal, sem um erro no meio.', glyph: '🔥', tier: 'prata' },
  { id: 'fogo-azul', nome: 'Fogo azul', desc: 'Vinte acertos seguidos. O terminal ficou azul de tão quente.', glyph: '🔥20', tier: 'ouro' },
  { id: 'plantao', nome: 'Plantão da madrugada', desc: 'Jogou entre meia-noite e cinco da manhã.', glyph: '03:00', tier: 'prata', roupa: 'plantao' },
  { id: 'jaqueta-dourada', nome: 'Jaqueta Dourada', desc: 'Três estrelas em todas as fases do Ato 0.', glyph: 'Au', tier: 'ouro', roupa: 'dourada' },
  { id: 'astronauta', nome: 'Astronauta', desc: 'Subiu o primeiro cluster Kubernetes, do zero.', glyph: 'k8s', tier: 'ouro', roupa: 'astronauta', futura: 'Ato 2' },
];

export const OUTFIT_INFO: Record<OutfitId, { nome: string; desc: string; medal?: string }> = {
  moletom: { nome: 'Moletom do crachá', desc: 'O uniforme de todo dia. Vem com a caneca.' },
  plantao: { nome: 'Preto de plantão', desc: 'Com pager. Para quem atende às 3h e finge que está tudo bem.', medal: 'plantao' },
  dourada: { nome: 'Jaqueta Dourada', desc: 'Para quem fechou o ato inteiro com três estrelas. Brilha no escuro do datacenter.', medal: 'jaqueta-dourada' },
  astronauta: { nome: 'Traje de astronauta', desc: 'Para quem orquestrou o próprio cluster. Capacete incluso, oxigênio não.', medal: 'astronauta' },
};

/** Coletáveis de acessório. `medal` é a conquista que libera; os que começam
 *  com "item-" são arquivos escondidos nas máquinas das fases (a engine
 *  confere no histórico quando você lê o arquivo). */
export type Item = { slot: 'caneca' | 'chapeu'; id: CanecaId | ChapeuId; nome: string; desc: string; medal?: string; onde?: string };
export const ITEMS: Item[] = [
  { slot: 'caneca', id: 'padrao', nome: 'Caneca da firma', desc: 'Branca com faixa vermelha. Nunca foi lavada.' },
  { slot: 'caneca', id: 'esquecida', nome: 'Caneca esquecida', desc: 'Alguém largou no rack em 2019. Tem vida dentro.', medal: 'item-esquecida', onde: 'escondida numa máquina do Ato 0' },
  { slot: 'caneca', id: 'manual', nome: 'Caneca do manual', desc: 'Para quem lê a documentação antes de perguntar.', medal: 'rtfm' },
  { slot: 'caneca', id: 'campeao', nome: 'Caneca de campeão', desc: 'Dourada. Café não fica mais gostoso, mas parece.', medal: 'tres-estrelas' },
  { slot: 'caneca', id: 'pinguim', nome: 'Caneca do pinguim', desc: 'Preta e amarela, de quem vive no terminal.', medal: 'item-pinguim', onde: 'escondida numa máquina do Ato 0' },
  { slot: 'chapeu', id: 'nenhum', nome: 'Cabeça limpa', desc: 'Só o cabelo, que já é muita coisa.' },
  { slot: 'chapeu', id: 'headset', nome: 'Headset do war room', desc: 'Para a call do incidente que já dura quatro horas.', medal: 'item-headset', onde: 'escondido numa máquina do Ato 0' },
  { slot: 'chapeu', id: 'gorro', nome: 'Gorro do datacenter', desc: 'O ar-condicionado do datacenter não perdoa.', medal: 'sem-rodinhas' },
  { slot: 'chapeu', id: 'bone', nome: 'Boné de trás pra frente', desc: 'Deploy relâmpago pede atitude.', medal: 'speedrun' },
  { slot: 'chapeu', id: 'coroa', nome: 'Coroa de papel', desc: 'Da festa de fim de ano. Para quem foi auditado e saiu limpo.', medal: 'auditado' },
];
export const itemUnlocked = (it: Item, got: Record<string, number>) => !it.medal || it.medal in got;

type State = { got: Record<string, number>; toast: { medal: Medal; k: number } | null; itemToast: { item: Item; k: number } | null };

class Medals {
  s: State = { got: {}, toast: null, itemToast: null };
  private subs = new Set<() => void>();
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<State>) { this.s = { ...this.s, ...p }; this.subs.forEach((f) => f()); }
  private onNew: ((m: Medal) => void) | null = null;

  constructor() { this.load(); }
  load() { fetch('/api/conquistas').then((r) => r.json()).then((got) => this.set({ got: got ?? {} })).catch(() => {}); }
  has(id: string) { return id in this.s.got; }
  /** Avisa quem quiser (o Marcão) quando sair uma conquista nova. */
  listen(f: (m: Medal) => void) { this.onNew = f; }

  async award(id: string) {
    if (this.has(id)) return;
    const m = MEDALS.find((x) => x.id === id);
    if (!m) return;
    this.set({ got: { ...this.s.got, [id]: Date.now() / 1000 } });
    try {
      const r = await fetch(`/api/conquistas/${id}`, { method: 'POST' });
      if (!r.ok || !(await r.json()).nova) return;
    } catch { return; }
    this.set({ toast: { medal: m, k: Date.now() } });
    setTimeout(() => { if (this.s.toast?.medal.id === id) this.set({ toast: null }); }, 6000);
    this.onNew?.(m);
  }
  closeToast() { this.set({ toast: null }); }
  /** A engine achou um coletável (já gravado do lado dela): só mostra. */
  found(id: string): Item | undefined {
    const it = ITEMS.find((x) => x.medal === 'item-' + id);
    const key = 'item-' + id;
    if (!it || this.has(key)) return it;
    this.set({ got: { ...this.s.got, [key]: Date.now() / 1000 }, itemToast: { item: it, k: Date.now() } });
    setTimeout(() => { if (this.s.itemToast?.item === it) this.set({ itemToast: null }); }, 7000);
    return it;
  }
  closeItemToast() { this.set({ itemToast: null }); }
}

export const medals = new Medals();
export function useMedals(): State {
  return useSyncExternalStore(medals.subscribe, () => medals.s);
}
export function outfitUnlocked(o: OutfitId, got: Record<string, number>) {
  const m = OUTFIT_INFO[o].medal;
  return !m || m in got;
}
