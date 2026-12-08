// O tema do jogo inteiro: claro (a janela clássica de sempre), escuro (cinza
// grafite, para jogar à noite) e OLED (preto puro: numa tela OLED o pixel
// preto fica apagado, e a bateria agradece). Fica guardado no navegador e vale
// para tudo: janelas, editor, terminais e viewport.
//
// No <html>: data-tema="claro|escuro|oled" e a classe .dk nos dois escuros
// (tema.css escreve as regras uma vez para os dois e só troca a paleta).
import { useSyncExternalStore } from 'react';

export type Tema = 'claro' | 'escuro' | 'oled';
export const TEMAS: { id: Tema; nome: string; ico: string; desc: string }[] = [
  { id: 'claro', nome: 'Claro', ico: '☀', desc: 'a janela clássica' },
  { id: 'escuro', nome: 'Escuro', ico: '🌙', desc: 'grafite, para a noite' },
  { id: 'oled', nome: 'OLED', ico: '⚫', desc: 'preto puro, poupa bateria' },
];

const KEY = 'sj-tema';
const ANTIGO = 'sj-editor-tema'; // o modo escuro que era só do editor

function lerTema(): Tema {
  const t = localStorage.getItem(KEY);
  if (t === 'claro' || t === 'escuro' || t === 'oled') return t;
  // quem já tinha ligado o editor escuro começa no tema escuro
  return localStorage.getItem(ANTIGO) === 'escuro' ? 'escuro' : 'claro';
}

let atual: Tema = lerTema();
const ouvintes = new Set<() => void>();

const COR_BARRA: Record<Tema, string> = { claro: '#2157d7', escuro: '#1b1e25', oled: '#000000' };

function aplicar(t: Tema) {
  const html = document.documentElement;
  html.dataset.tema = t;
  html.classList.toggle('dk', t !== 'claro');
  html.style.colorScheme = t === 'claro' ? 'light' : 'dark';
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.content = COR_BARRA[t];
}

export function temaAtual(): Tema { return atual; }

export function setTema(t: Tema) {
  if (t === atual) return;
  atual = t;
  localStorage.setItem(KEY, t);
  aplicar(t);
  ouvintes.forEach((f) => f());
}

/** O próximo da lista (claro → escuro → OLED → claro). */
export function proximoTema(t: Tema = atual): Tema {
  const i = TEMAS.findIndex((x) => x.id === t);
  return TEMAS[(i + 1) % TEMAS.length].id;
}

export function onTema(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function useTema(): Tema {
  return useSyncExternalStore(onTema, temaAtual, temaAtual);
}

/** Aplica o tema guardado antes do primeiro desenho (sem piscar o claro). */
export function iniciarTema() { aplicar(atual); }
