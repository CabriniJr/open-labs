// Os desenhos dos itens da loja (o preço e o tamanho ficam no engine/loja.yaml;
// aqui só o pixel). Cada item é desenhado no canto da sua posição (x, y) em
// pixels da cena. Arte original, só retângulos, como o resto do escritório.
import { corDoEmissor } from '../certificado';

type Ctx = CanvasRenderingContext2D;
export type Posto = { id: string; x: number; y: number };

function r(c: Ctx, x: number, y: number, w: number, h: number, cor: string) { c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), w, h); }

/** tamanho de um item no canto (o quadro de certificado é fixo) */
export const TAM_CERT = { w: 12, h: 9 };
const ARCO = ['#ff3b3b', '#ff9f1a', '#ffe14d', '#35d46a', '#3aa0ff', '#a55eea'];

const DESENHO: Record<string, (c: Ctx, x: number, y: number, t: number) => void> = {
  pato: (c, x, y) => { r(c, x, y + 1, 3, 3, '#ffd12a'); r(c, x + 1, y, 2, 2, '#ffd12a'); r(c, x + 3, y + 1, 1, 1, '#ff8a00'); r(c, x + 2, y, 1, 1, '#222'); },
  cacto: (c, x, y) => {
    r(c, x + 1, y, 2, 5, '#3d9a4a'); r(c, x, y + 1, 1, 2, '#3d9a4a'); r(c, x + 3, y + 2, 1, 2, '#3d9a4a'); r(c, x + 1, y, 1, 1, '#ff6fa8');
    r(c, x, y + 5, 4, 2, '#b5562e');
  },
  planta: (c, x, y, t) => {
    const b = Math.round(Math.sin(t * 1.3) * 0.6);
    r(c, x + 1 + b, y, 2, 3, '#2e8b57'); r(c, x + 4 + b, y + 1, 3, 3, '#2e8b57'); r(c, x, y + 3, 3, 3, '#37a865'); r(c, x + 3, y + 3, 2, 4, '#37a865'); r(c, x + 5, y + 4, 2, 2, '#2e8b57');
    r(c, x + 1, y + 7, 5, 3, '#c97b3c'); r(c, x + 1, y + 7, 5, 1, '#a35f2a');
  },
  'poster-pinguim': (c, x, y) => {
    r(c, x, y, 7, 9, '#f4f1e6'); r(c, x, y, 7, 1, '#d8d2c4');
    r(c, x + 2, y + 2, 3, 5, '#1b1b1b'); r(c, x + 3, y + 4, 1, 2, '#fff'); r(c, x + 3, y + 3, 1, 1, '#ffb000'); r(c, x + 2, y + 7, 1, 1, '#ffb000'); r(c, x + 4, y + 7, 1, 1, '#ffb000');
  },
  'poster-roda': (c, x, y, t) => {
    r(c, x, y, 8, 8, '#2f6fd6'); r(c, x + 3, y + 3, 2, 2, '#fff');
    const k = Math.floor(t / 2) % 2; // o leme gira devagar
    for (const [dx, dy] of k ? [[3, 1], [3, 6], [1, 3], [6, 3]] : [[1, 1], [6, 1], [1, 6], [6, 6]]) r(c, x + dx, y + dy, 1, 1, '#fff');
  },
  'lampada-lava': (c, x, y, t) => {
    r(c, x, y + 1, 3, 4, '#6c2bd9'); r(c, x + 1, y, 1, 1, '#999');
    const b = Math.floor(t * 1.5) % 4; r(c, x + 1, y + 1 + (b < 2 ? b : 4 - b), 1, 2, '#ff7a1a');
    r(c, x, y + 5, 3, 2, '#9a9a9a');
  },
  tapete: (c, x, y) => {
    r(c, x, y, 16, 5, '#a8323e'); r(c, x + 1, y + 1, 14, 3, '#c9484f');
    for (let i = 0; i < 4; i++) r(c, x + 2 + i * 4, y + 2, 2, 1, '#f2c66d');
  },
  'quadro-branco': (c, x, y, t) => {
    r(c, x, y, 12, 8, '#9aa3ad'); r(c, x + 1, y + 1, 10, 6, '#fbfbfb');
    r(c, x + 2, y + 2, 2, 2, '#3a7bd5'); r(c, x + 8, y + 2, 2, 2, '#e74c3c'); r(c, x + 4, y + 3, 4, 1, '#333');
    r(c, x + 5, y + 5, 2 + (Math.floor(t) % 3), 1, '#2ecc71'); // alguém sempre completando o desenho
  },
  'caixa-som': (c, x, y, t) => {
    r(c, x, y, 4, 6, '#222'); const p = Math.floor(t * 4) % 2;
    r(c, x + 1, y + 1, 2, 1, '#555'); r(c, x + 1 - p * 0, y + 3, 2, 2, p ? '#888' : '#666');
    if (p) r(c, x + 4, y + 1, 1, 1, '#8fd3ff');
  },
  cafeteira: (c, x, y, t) => {
    r(c, x, y + 1, 6, 6, '#5f6b73'); r(c, x + 1, y + 3, 3, 3, '#2b2f33'); r(c, x + 5, y + 2, 1, 1, Math.floor(t * 2) % 2 ? '#e74c3c' : '#7a1f17');
    const v = Math.floor(t * 3) % 3; r(c, x + 2, y - v, 1, 1, 'rgba(255,255,255,.7)');
  },
  'teclado-rgb': (c, x, y, t) => {
    r(c, x, y, 8, 2, '#1d1d24');
    for (let i = 0; i < 7; i++) r(c, x + 0.5 + i, y, 1, 1, ARCO[(i + Math.floor(t * 8)) % ARCO.length]);
  },
  gato: (c, x, y, t) => {
    r(c, x + 1, y + 2, 5, 3, '#e08a2c'); r(c, x, y + 1, 3, 3, '#e08a2c'); r(c, x, y, 1, 1, '#e08a2c'); r(c, x + 2, y, 1, 1, '#e08a2c');
    r(c, x + 1, y + 2, 1, 1, Math.floor(t / 3) % 4 ? '#222' : '#e08a2c'); // pisca devagar
    r(c, x + 6, y + 1 + (Math.floor(t * 2) % 2), 1, 2, '#c4741f'); r(c, x + 2, y + 3, 3, 1, '#c4741f');
  },
  'monitor-extra': (c, x, y, t) => {
    r(c, x, y, 9, 6, '#1d2433'); r(c, x + 1, y + 1, 7, 4, '#0b1520');
    for (let i = 0; i < 7; i++) r(c, x + 1 + i, y + 4 - (Math.round(Math.sin(t * 2 + i) + 1) % 3), 1, 1, '#2ecc71');
    r(c, x + 4, y + 6, 1, 1, '#333'); r(c, x + 2, y + 7, 5, 1, '#333');
  },
  frigobar: (c, x, y) => { r(c, x, y, 7, 9, '#dfe6e9'); r(c, x, y + 3, 7, 1, '#b2bec3'); r(c, x + 5, y + 1, 1, 2, '#636e72'); r(c, x + 5, y + 5, 1, 2, '#636e72'); r(c, x + 1, y + 5, 2, 1, '#00b894'); },
  cadeira: (c, x, y) => {
    r(c, x + 1, y, 5, 6, '#1e1e24'); r(c, x + 2, y + 1, 3, 4, '#d63031'); r(c, x, y + 6, 7, 2, '#1e1e24');
    r(c, x + 3, y + 8, 1, 2, '#555'); r(c, x + 1, y + 10, 5, 1, '#555');
  },
  'rack-1u': (c, x, y, t) => {
    r(c, x, y, 10, 12, '#2b2f3a'); r(c, x, y, 10, 1, '#444');
    for (let i = 0; i < 3; i++) {
      r(c, x + 1, y + 2 + i * 3, 8, 2, '#3c4150');
      if (Math.floor(t * 6 + i * 1.7) % 3) r(c, x + 7, y + 2 + i * 3, 1, 1, '#2ecc71');
      r(c, x + 2, y + 2 + i * 3, 3, 1, '#222');
    }
  },
};

/** o quadrinho de certificado na parede: moldura, papel e o selo */
function quadro(c: Ctx, id: string, x: number, y: number) {
  r(c, x, y, 12, 9, '#7a4f25'); r(c, x + 1, y + 1, 10, 7, '#f6ebc8');
  r(c, x + 2, y + 2, 6, 1, '#8b7d5a'); r(c, x + 2, y + 4, 5, 1, '#b0a37e');
  r(c, x + 8, y + 5, 2, 2, corDoEmissor(id)); r(c, x + 8, y + 5, 1, 1, '#ffd84d');
}

export function desenharItem(c: Ctx, id: string, x: number, y: number, t: number) {
  if (id.startsWith('cert:')) return quadro(c, id.slice(5), x, y);
  DESENHO[id]?.(c, x, y, t);
}

export const temDesenho = (id: string) => id.startsWith('cert:') || id in DESENHO;

/** desenha o arranjo do canto: o que é de chão primeiro, depois de cima para baixo */
export function desenharDecor(c: Ctx, canto: { x: number; y: number }, decor: Posto[], t: number, chao: (id: string) => boolean) {
  const ordem = [...decor].sort((a, b) => Number(chao(b.id)) - Number(chao(a.id)) || a.y - b.y);
  for (const p of ordem) desenharItem(c, p.id, canto.x + p.x, canto.y + p.y, t);
}
