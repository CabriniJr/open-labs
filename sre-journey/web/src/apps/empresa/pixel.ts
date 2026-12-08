// Pinta a cena em pixel art (arte original, só retângulos). Nada de lógica
// aqui: o que está em cada lugar vem do cena.ts.
import { escrever } from '../../game/pixelfonte';
import { desenharDecor, desenharItem, type Posto } from './decor';
import { MESA_CANTO, MW, type Caixa, type Cena, type Estagio, type Minion, type Rack, type Sala, type Telao } from './cena';

const PELE = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69', '#ffdbac', '#a8693f'];
const CABELO = ['#2a1c10', '#5a3a1a', '#d9a441', '#111', '#a83232', '#6b6b6b'];
const ROUPA = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e84393', '#34495e'];
const PISO: Record<Estagio, [string, string]> = { garagem: ['#77736c', '#6c6862'], pequena: ['#9c7a52', '#8f6f4a'], media: ['#3e5c8a', '#3a5682'], multinacional: ['#4b4b5a', '#45454f'] };
const ZONA = ['rgba(255,214,102,.22)', 'rgba(102,204,255,.22)', 'rgba(170,255,140,.22)', 'rgba(255,140,200,.22)'];
const ZONA_TAG = ['#c9a227', '#2f8fc9', '#5aa83c', '#c9478f'];

type Ctx = CanvasRenderingContext2D;
function r(c: Ctx, x: number, y: number, w: number, h: number, cor: string) { c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), w, h); }

/** etiqueta pixelada que cabe na largura (corta o nome se precisar) */
function etiqueta(c: Ctx, txt: string, x: number, y: number, w: number, cor: string) {
  const cabe = Math.max(1, Math.floor((w - 2) / 4));
  const t = txt.length > cabe ? txt.slice(0, Math.max(1, cabe - 1)) + '.' : txt;
  r(c, x, y, Math.min(w, t.length * 4 + 3), 7, cor);
  escrever(c, t, x + 2, y + 1, '#fff'); // a fonte pixel 3×5: nítida em qualquer escala
}

function piso(c: Ctx, b: Caixa, a: string, z: string, passo = 6) {
  for (let yy = 0; yy < b.h; yy += passo) for (let xx = 0; xx < b.w; xx += passo) r(c, b.x + xx, b.y + yy, Math.min(passo, b.w - xx), Math.min(passo, b.h - yy), (xx + yy) % (passo * 2) ? a : z);
}

/** um minion chibi 8×12; pulo: deslocamento para cima (hover) */
export function minion(c: Ctx, m: Minion, t: number, pulo = 0) {
  const flow = m.fazendo === 'flow';
  const x = m.x + (flow ? (Math.floor(t * 16) % 2 ? 1 : -1) : 0), y = m.y - pulo - (flow && Math.floor(t * 8) % 2 ? 1 : 0);
  const marcao = m.papel === 'marcao';
  const pele = PELE[m.cor % PELE.length], cab = marcao ? '#3b2412' : CABELO[m.cabelo], roupa = marcao ? '#2c3e50' : m.papel === 'noc' ? '#1f2a44' : ROUPA[m.cor];
  r(c, x + 1, y + 6, 6, 4, roupa);
  const dig = (m.sentado || flow) && Math.floor(t * (flow ? 14 : 6) + m.cor) % 2;
  if (flow) { // esmurrando o teclado: braço lá em cima, braço lá embaixo
    r(c, x - 1, y + (dig ? 3 : 7), 2, 3, pele); r(c, x + 7, y + (dig ? 7 : 3), 2, 3, pele);
  } else { r(c, x, y + 6 + (dig ? 1 : 0), 1, 3, pele); r(c, x + 7, y + 6 + (dig ? 0 : 1), 1, 3, pele); }
  if (marcao || m.fazendo === 'copa') { r(c, x + 7, y + 5, 2, 3, '#eee'); r(c, x + 7, y + 5, 2, 1, '#6b4a2f'); } // a caneca
  if (m.papel === 'ferias') { r(c, x - 4, y + 7, 4, 4, '#c0392b'); r(c, x - 3, y + 6, 2, 1, '#333'); r(c, x + 1, y + 6, 6, 1, '#fff'); } // mala e camisa havaiana
  if (!m.sentado) {
    const p = m.anda ? Math.floor(t * 8 + m.cor) % 2 : 0;
    r(c, x + 2, y + 10, 1, 2 - p, '#222'); r(c, x + 5, y + 10, 1, 1 + p, '#222');
  }
  r(c, x + 1, y + 1, 6, 5, pele);
  r(c, x + 1, y, 6, 2, cab); r(c, x + 1, y + 2, 1, 2, cab);
  if (marcao) { r(c, x + 1, y + 4, 6, 2, cab); r(c, x + 3, y + 4, 2, 1, pele); }
  const ox = m.fazendo === 'olhando' ? (m.olha ?? 0) : 0; // os olhos viram para quem está no flow
  if (flow) { r(c, x + 2, y + 2, 1, 2, '#111'); r(c, x + 5, y + 2, 1, 2, '#111'); }
  else if (Math.floor(t * 1.3 + m.cor * 0.7) % 7 !== 0) { r(c, x + 2 + ox, y + 3, 1, 1, '#111'); r(c, x + 5 + ox, y + 3, 1, 1, '#111'); }
  if (m.estado === 'fogo' || flow) r(c, x + 3, y + 4, 2, 2, '#511');
  else if (m.fazendo === 'olhando') r(c, x + 3, y + 4, 2, 2, '#7a3b2e'); // boquiaberto
  else if (!marcao) r(c, x + 3, y + 5, 2, 1, '#a0522d');
  if (m.acessorio === 'oculos' || marcao) { r(c, x + 1, y + 3, 6, 1, 'rgba(20,20,20,.55)'); r(c, x + 2, y + 3, 1, 1, '#111'); r(c, x + 5, y + 3, 1, 1, '#111'); }
  if (m.acessorio === 'fone' || m.papel === 'noc') { r(c, x + 1, y - 1, 6, 1, '#222'); r(c, x, y + 2, 1, 2, '#222'); r(c, x + 7, y + 2, 1, 2, '#222'); }
  if (m.acessorio === 'bone' && m.papel !== 'noc') { r(c, x + 1, y - 1, 6, 2, ROUPA[(m.cor + 3) % ROUPA.length]); r(c, x + 5, y + 1, 3, 1, ROUPA[(m.cor + 3) % ROUPA.length]); }
  if (m.estado === 'fogo' && m.anda && Math.floor(t * 3 + m.cor) % 2) { r(c, x + 3, y - 5, 1, 3, '#ff3b3b'); r(c, x + 3, y - 1, 1, 1, '#ff3b3b'); }
  if (flow) { // o fogo na cabeça e o grito
    for (let i = 0; i < 4; i++) { const h = 2 + ((Math.floor(t * 12) + i * 3) % 4); r(c, x + 1 + i * 2, y - h, 2, h, ['#ff5a1f', '#ffb000', '#ffe066'][(i + Math.floor(t * 10)) % 3]); }
    r(c, x + 9, y - 9, 19, 7, '#fff'); c.fillStyle = '#c0392b'; c.font = 'bold 6px monospace'; c.fillText('AAAA'.slice(0, 1 + (Math.floor(t * 6) % 4)) + '!', x + 10, y - 3.5);
  }
  if (m.fazendo === 'olhando' && Math.floor(t * 2 + m.cor) % 4 === 0) { r(c, x + 3, y - 5, 1, 3, '#ffd479'); r(c, x + 3, y - 1, 1, 1, '#ffd479'); }
  // conversando (copa e corredor): os três pontinhos
  if ((m.fazendo === 'copa' || m.fazendo === 'papo') && Math.floor(t * 0.8 + m.cor) % 3 === 0) {
    r(c, x + 1, y - 6, 8, 4, '#fff');
    for (let i = 0; i < 3; i++) if (Math.floor(t * 4) % 4 > i) r(c, x + 2 + i * 2, y - 5, 1, 1, '#333');
  }
}

function mesa(c: Ctx, s: Sala, mx: number, my: number, t: number, k: number) {
  r(c, mx, my + 9, 11, 3, '#6b4a2f'); r(c, mx + 1, my + 12, 1, 3, '#4a321f'); r(c, mx + 9, my + 12, 1, 3, '#4a321f');
  r(c, mx + 7, my + 5, 4, 4, '#1d2433');
  const brilho = s.estado === 'fogo' && Math.floor(t * 4 + k) % 2 ? '#ff4d4d' : s.cego ? '#666' : '#5fd3ff';
  r(c, mx + 6, my + 6, 1, 2, brilho);
}

function mesaVazia(c: Ctx, mx: number, my: number, ferias = false) {
  r(c, mx, my + 9, 11, 3, '#6b4a2f'); r(c, mx + 1, my + 12, 1, 3, '#4a321f'); r(c, mx + 9, my + 12, 1, 3, '#4a321f');
  r(c, mx + 7, my + 5, 4, 4, '#1d2433');
  r(c, mx + 2, my + 4, 4, 5, 'rgba(0,0,0,.18)'); // a cadeira vazia
  if (ferias) { r(c, mx + 3, my + 1, 1, 8, '#8b5a2b'); r(c, mx + 1, my, 5, 2, '#2ecc71'); r(c, mx, my + 1, 2, 1, '#2ecc71'); r(c, mx + 5, my + 1, 2, 1, '#2ecc71'); } // 🌴 de férias
}

function zona(c: Ctx, s: Sala, i: number, t: number) {
  c.fillStyle = ZONA[i % ZONA.length]; c.fillRect(s.x, s.y + 2, s.w, s.h - 4);
  s.mesas.forEach((m, k) => mesa(c, s, m.x, m.y, t, k));
  if (s.estado === 'fogo') {
    for (let i2 = 0; i2 < 5; i2++) { const h = 3 + Math.round((Math.sin(t * 9 + i2 * 1.7) + 1) * 3); r(c, s.x + s.w - 11 + i2 * 2, s.y + s.h - 3 - h, 2, h, ['#ff5a1f', '#ffb000', '#ffe066'][(i2 + Math.floor(t * 8)) % 3]); }
    if (Math.floor(t * 2) % 2) { c.fillStyle = 'rgba(255,40,0,.12)'; c.fillRect(s.x, s.y, s.w, s.h); }
  }
  if (s.estado === 'alerta') { r(c, s.x + s.w - 7, s.y + 1, 6, 2, '#333'); r(c, s.x + s.w - 6, s.y - 2, 4, 3, Math.floor(t * 3) % 2 ? '#ffcc00' : '#7a6200'); }
}

function rack(c: Ctx, k: Rack, t: number) {
  if (k.estado === 'vazio') { c.strokeStyle = '#6a6488'; c.setLineDash([2, 2]); c.strokeRect(k.x + 0.5, k.y + 0.5, 11, 28); c.setLineDash([]); return; }
  r(c, k.x, k.y, 12, 29, '#2b2f3a');
  for (let i = 0; i < 6; i++) {
    r(c, k.x + 2, k.y + 3 + i * 4, 8, 2, '#444');
    const liga = k.estado === 'ok' ? Math.floor(t * 5 + i * 1.3) % 3 !== 0 : Math.floor(t * 2) % 2 === 0;
    if (liga) r(c, k.x + 8, k.y + 3 + i * 4, 1, 2, k.estado === 'ok' ? '#2ecc71' : '#e74c3c');
  }
}

function parede(c: Ctx, b: Caixa) { r(c, b.x - 3, b.y - 3, b.w + 6, b.h + 6, '#5c5478'); }

function copa(c: Ctx, b: Caixa, t: number) {
  parede(c, b); piso(c, b, '#d9d4c7', '#cfc9ba', 4);
  r(c, b.x + 44, b.y + 2, 24, 7, '#8b6b4a');                 // a bancada
  r(c, b.x + 46, b.y - 2, 6, 8, '#7f8c8d'); r(c, b.x + 47, b.y, 4, 2, Math.floor(t * 2) % 2 ? '#c0392b' : '#7a1f17'); // a cafeteira
  r(c, b.x + 60, b.y - 3, 7, 12, '#ecf0f1'); r(c, b.x + 65, b.y + 1, 1, 3, '#95a5a6'); // a geladeira
  r(c, b.x + 20, b.y + 26, 18, 8, '#a0522d'); r(c, b.x + 22, b.y + 34, 2, 3, '#6b3a1d'); r(c, b.x + 34, b.y + 34, 2, 3, '#6b3a1d'); // a mesa
  r(c, b.x + 27, b.y + 27, 4, 2, '#f5e6c8');                 // o bolo de alguém
  r(c, b.x + 2, b.y + b.h - 8, 4, 5, '#2e8b57'); r(c, b.x + 2, b.y + b.h - 3, 4, 2, '#8b5a2b');
  etiqueta(c, 'COPA', b.x, b.y - 10, 40, '#8b6b4a');
}

function telao(c: Ctx, x: number, y: number, tl: Telao, t: number, k: number) {
  r(c, x, y, 18, 10, '#0b0f1a');
  if (tl === 'cego') { for (let i = 0; i < 12; i++) r(c, x + 1 + ((i * 7 + Math.floor(t * 12)) % 16), y + 1 + ((i * 3 + k) % 8), 1, 1, '#555'); return; } // chiado: sem dados
  const cor = tl === 'ok' ? '#2ecc71' : tl === 'fogo' ? '#ff4d4d' : '#ffcc00';
  for (let i = 0; i < 16; i++) {
    const v = tl === 'ok' ? 4 + Math.round(Math.sin(t * 2 + i * 0.8 + k) * 2) : Math.min(8, 2 + Math.round(i * 0.4 + Math.sin(t * 5 + i) ));
    r(c, x + 1 + i, y + 9 - v, 1, 1, cor);
  }
}

function command(c: Ctx, b: Caixa & { teloes: Telao[] }, t: number) {
  parede(c, b); piso(c, b, '#20243a', '#1c2034', 4);
  b.teloes.slice(0, 4).forEach((tl, k) => telao(c, b.x + 4 + k * 20, b.y + 2, tl, t, k));
  r(c, b.x + 14, b.y + 31, 56, 4, '#2c3e50');                // os consoles
  for (let k = 0; k < 6; k++) r(c, b.x + 16 + k * 9, b.y + 30, 4, 2, k % 2 ? '#5fd3ff' : '#2ecc71');
  // a parede de vidro com a porta fechada (é sala separada)
  c.fillStyle = 'rgba(160,220,255,.16)'; c.fillRect(b.x, b.y + b.h - 4, b.w, 4);
  r(c, b.x + b.w - 14, b.y + b.h - 4, 10, 4, '#6b4a2f'); r(c, b.x + b.w - 6, b.y + b.h - 3, 1, 1, '#ffd479');
  const algum = b.teloes.some((x) => x === 'fogo');
  if (algum && Math.floor(t * 3) % 2) { c.fillStyle = 'rgba(255,0,0,.12)'; c.fillRect(b.x, b.y, b.w, b.h); }
  etiqueta(c, 'COMMAND CENTER', b.x, b.y - 10, b.w, '#1f2a44');
}

function garagem(c: Ctx, b: Caixa, t: number) {
  parede(c, b); piso(c, b, '#77736c', '#6c6862');
  for (let i = 0; i < 9; i++) r(c, b.x + b.w - 4, b.y + 4 + i * 7, 4, 5, i % 2 ? '#9a948a' : '#8a8378'); // o portão de enrolar
  r(c, b.x + 8, b.y + b.h - 10, 14, 5, 'rgba(0,0,0,.25)');   // mancha de óleo
  // a bancada com o PC
  r(c, b.x + 24, b.y + 40, 34, 4, '#6b4a2f'); r(c, b.x + 26, b.y + 44, 2, 8, '#4a321f'); r(c, b.x + 54, b.y + 44, 2, 8, '#4a321f');
  r(c, b.x + 44, b.y + 28, 12, 10, '#1d2433'); r(c, b.x + 45, b.y + 29, 10, 8, Math.floor(t * 2) % 2 ? '#5fd3ff' : '#4cc3ef'); r(c, b.x + 49, b.y + 38, 2, 2, '#333');
  r(c, b.x + 46, b.y + 31, 6, 1, '#1d2433'); r(c, b.x + 46, b.y + 33, 4, 1, '#1d2433'); // o terminal
  r(c, b.x + 30, b.y + 36, 6, 4, '#c0392b');                // a caixa de pizza
  // o rack improvisado: estante de madeira com PCs velhos e cabo pra todo lado
  const rx = b.x + 86, ry = b.y + 12;
  r(c, rx, ry, 3, 50, '#8b5a2b'); r(c, rx + 27, ry, 3, 50, '#8b5a2b');
  for (let i = 0; i < 4; i++) {
    r(c, rx, ry + 10 + i * 12, 30, 2, '#8b5a2b');
    r(c, rx + 4, ry + 2 + i * 12, 22, 8, i === 2 ? '#d8d2c4' : '#3a3d48');
    if (Math.floor(t * 4 + i * 1.7) % 3) r(c, rx + 22, ry + 4 + i * 12, 2, 1, '#2ecc71');
  }
  c.strokeStyle = '#e67e22'; c.beginPath(); c.moveTo(rx + 15, ry + 50); c.quadraticCurveTo(rx - 10, ry + 62, b.x + 52, b.y + 44); c.stroke();
  c.strokeStyle = '#3498db'; c.beginPath(); c.moveTo(rx + 6, ry + 50); c.quadraticCurveTo(rx - 20, ry + 58, b.x + 44, b.y + 44); c.stroke();
  r(c, rx + 34, ry + 40, 8, 8, '#bdc3c7'); r(c, rx + 36, ry + 42, 4, 4, Math.floor(t * 10) % 2 ? '#7f8c8d' : '#95a5a6'); // o ventilador
  etiqueta(c, 'GARAGEM', b.x, b.y - 10, 60, '#6c6862');
}

function cantoSala(c: Ctx, b: Caixa, t: number) {
  parede(c, b); piso(c, b, '#c8b48f', '#bea985', 4);
  r(c, b.x, b.y, b.w, 7, '#e9dcc1');                         // a parede do fundo, onde vão os quadros
  const mx = b.x + MESA_CANTO.x, my = b.y + MESA_CANTO.y;
  r(c, mx - 3, my + 9, 17, 3, '#6b4a2f'); r(c, mx - 2, my + 12, 1, 3, '#4a321f'); r(c, mx + 12, my + 12, 1, 3, '#4a321f');
  r(c, mx + 7, my + 5, 4, 4, '#1d2433'); r(c, mx + 6, my + 6, 1, 2, Math.floor(t * 2) % 2 ? '#5fd3ff' : '#4cc3ef');
  etiqueta(c, 'SEU CANTO', b.x, b.y - 10, 40, '#b5562e');
}

/** extra: o arranjo do canto e, no modo decorar, o item fantasma sob o mouse */
export type Extra = { decor?: Posto[]; chao?: (id: string) => boolean; fantasma?: Posto & { w: number; h: number; ok: boolean }; decorando?: boolean };

/** pinta tudo; hover: o minion sob o mouse e há quanto tempo (para o pulo) */
export function pintar(c: Ctx, cena: Cena, t: number, hover?: { id: string; desde: number }, extra: Extra = {}) {
  c.imageSmoothingEnabled = false;
  r(c, 0, 0, cena.W, cena.H, '#2f2a45');
  if (cena.garagem) garagem(c, cena.garagem, t);
  if (cena.salao && cena.servidor) {
    const sl = cena.salao, [a, b] = PISO[cena.estagio];
    parede(c, sl); piso(c, sl, a, b);
    for (const px of [sl.x + 1, cena.servidor.x - 5]) { r(c, px, sl.y + sl.h - 7, 4, 4, '#2e8b57'); r(c, px, sl.y + sl.h - 3, 4, 2, '#8b5a2b'); }
    for (let xx = sl.x + 8; xx < cena.servidor.x - 10; xx += 30) r(c, xx, sl.y - 3, 14, 2, '#9fd8ff');
    const ferias = new Set(cena.ferias);
    for (const m of cena.vazias) mesaVazia(c, m.x, m.y);
    cena.salas.forEach((s, i) => zona(c, s, i, t));
    for (const s of cena.salas) for (const m of s.mesas) if (ferias.has(m) || cena.minions.every((x) => !(x.time === s.time && x.fazendo !== 'copa' && Math.abs(x.y - m.y) < 6 && Math.abs(x.x - m.x) < 14))) mesaVazia(c, m.x, m.y, ferias.has(m));
    const sv = cena.servidor;
    r(c, sv.x, sv.y, sv.w, sv.h, '#232036'); r(c, sv.x, sv.y, 1, sv.h, '#5c5478');
    for (const k of cena.racks) rack(c, k, t);
    // as etiquetas: nome inteiro; se encostar na anterior, sobe um degrau
    const tags = [...cena.salas.map((s, i) => ({ t: s.nome.toUpperCase(), x: s.x, cor: ZONA_TAG[i % ZONA_TAG.length] })), { t: 'SERVIDORES', x: sv.x, cor: '#444058' }];
    const fim = [-99, -99];
    for (const g of tags) {
      g.x = Math.min(g.x, cena.W - (g.t.length * 4 + 6));
      const w = g.t.length * 4 + 3, nivel = g.x > fim[0] + 1 ? 0 : g.x > fim[1] + 1 ? 1 : 0;
      etiqueta(c, g.t, g.x, sv.y - 10 - nivel * 8, w + 2, g.cor);
      fim[nivel] = g.x + w;
    }
    r(c, 4, cena.corredorY - 3, cena.W - 8, 1, '#4a4466');
  }
  if (cena.copa) copa(c, cena.copa, t);
  if (cena.command) command(c, cena.command, t);
  if (cena.canto && !cena.garagem) cantoSala(c, cena.canto, t);
  if (cena.canto && extra.decor?.length) desenharDecor(c, cena.canto, extra.decor, t, extra.chao ?? (() => false));
  const ordem = [...cena.minions].sort((a, b) => a.y - b.y);
  for (const m of ordem) {
    const dt = hover && hover.id === m.id ? t - hover.desde : -1;
    const pulo = dt >= 0 && dt < 0.6 ? Math.round(Math.sin((dt / 0.6) * Math.PI) * 4) : 0;
    minion(c, m, t, pulo);
    if ((m.fazendo === 'mesa' || m.fazendo === 'olhando' || m.fazendo === 'flow') && m.time) { const s = cena.salas.find((x) => x.time === m.time); const mm = s?.mesas.find((q) => q.x + 2 === m.x && q.y === m.y); if (s && mm) mesa(c, s, mm.x, mm.y, t, 0); }
    if (m.papel === 'voce' && cena.garagem) { const g = cena.garagem; r(c, g.x + 24, g.y + 40, 34, 4, '#6b4a2f'); }
    if (m.papel === 'voce' && cena.canto && !cena.garagem) { const k = cena.canto; r(c, k.x + MESA_CANTO.x - 3, k.y + MESA_CANTO.y + 9, 17, 3, '#6b4a2f'); }
    if (hover && hover.id === m.id) { c.strokeStyle = '#fff'; c.strokeRect(m.x - 1.5, m.y - pulo - 1.5, MW + 3, 15); }
  }
  if (cena.canto && extra.decorando) {
    const k = cena.canto;
    c.strokeStyle = 'rgba(255,212,121,.8)'; c.setLineDash([2, 2]); c.strokeRect(k.x + 0.5, k.y + 0.5, k.w - 1, k.h - 1); c.setLineDash([]);
    const f = extra.fantasma;
    if (f) {
      c.globalAlpha = 0.75; desenharItem(c, f.id, k.x + f.x, k.y + f.y, t); c.globalAlpha = 1;
      c.strokeStyle = f.ok ? '#7dff9a' : '#ff5a5a'; c.strokeRect(k.x + f.x - 0.5, k.y + f.y - 0.5, f.w + 1, f.h + 1);
    }
  }
}
