// O que está tocando agora, para quem precisa saber: o player da bandeja
// mostra, o Marcão dança. Fonte "spotify" é o player da máquina (MPRIS pela
// engine); "jogo" é a trilha gerada em som.ts.
import { useSyncExternalStore } from 'react';

export type Tocando = { player: string; status: string; titulo: string; artista: string; album: string; capa?: string; dur?: number; pos?: number };
export type EstadoMusica = {
  fonte: 'jogo' | 'maquina' | null; // quem está tocando de fato
  maquina: Tocando | null;          // o que o player da máquina mostra (tocando ou pausado)
  trilha: boolean;                  // a trilha do jogo está ligada
  bpm: number;                      // para o Marcão balançar no tempo
};

let estado: EstadoMusica = { fonte: null, maquina: null, trilha: false, bpm: 76 };
const ouvintes = new Set<() => void>();

export function setEstadoMusica(p: Partial<EstadoMusica>) {
  const n = { ...estado, ...p };
  const tocaMaquina = n.maquina?.status === 'Playing';
  n.fonte = tocaMaquina ? 'maquina' : n.trilha ? 'jogo' : null;
  n.bpm = tocaMaquina ? 104 : 76; // sem BPM no MPRIS: um tempo médio de pop que combina com quase tudo
  if (JSON.stringify(n) === JSON.stringify(estado)) return;
  estado = n;
  ouvintes.forEach((f) => f());
}
export const estadoMusica = () => estado;
export function useMusica(): EstadoMusica {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => estado);
}
