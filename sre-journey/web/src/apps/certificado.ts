// O certificado em pixel art (arte original, só retângulos e a fonte 3×5):
// pergaminho com a moldura na cor do emissor, o título, o ícone do assunto, o
// selo com a sigla e a assinatura do Marcão. Trancado, é a silhueta cinza do
// que você vai ganhar. O mesmo desenho, menor, vira o quadro do seu canto.
import { escrever, larguraTexto, quebrar } from '../game/pixelfonte';

export const CERT_W = 112, CERT_H = 76;
export type DadosCert = { id: string; sigla: string; titulo: string; emissor: string; dia?: number };

const CORES = ['#2f6fb3', '#3e8e5a', '#8e3e6b', '#b3862f', '#4b4bb3', '#b34b3a'];
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
export const corDoEmissor = (emissor: string) => CORES[hash(emissor) % CORES.length];

type Ctx = CanvasRenderingContext2D;
const r = (c: Ctx, x: number, y: number, w: number, h: number, cor: string) => { c.fillStyle = cor; c.fillRect(x, y, w, h); };

/** o assunto pelo id/título: pinguim (Linux), sinal (observabilidade), leme (Kubernetes) ou terminal */
export function assunto(d: DadosCert): 'pinguim' | 'sinal' | 'leme' | 'terminal' {
  const s = `${d.id} ${d.titulo}`.toLowerCase();
  if (/kube|k8s|cka|cluster/.test(s)) return 'leme';
  if (/observ|otel|collector|sinal|prometheus/.test(s)) return 'sinal';
  if (/linux|pinguim|processo|terminal/.test(s)) return 'pinguim';
  return 'terminal';
}

function icone(c: Ctx, tipo: ReturnType<typeof assunto>, x: number, y: number, cinza: boolean) {
  const k = (cor: string) => (cinza ? '#9a948a' : cor);
  if (tipo === 'pinguim') {
    r(c, x + 3, y, 6, 3, k('#1d1d24')); r(c, x + 2, y + 3, 8, 8, k('#1d1d24'));
    r(c, x + 4, y + 4, 4, 6, cinza ? '#c9c3b6' : '#f4f1e8'); r(c, x + 4, y + 1, 1, 1, '#fff'); r(c, x + 7, y + 1, 1, 1, '#fff');
    r(c, x + 5, y + 2, 2, 1, k('#f0a020')); r(c, x + 2, y + 11, 3, 1, k('#f0a020')); r(c, x + 7, y + 11, 3, 1, k('#f0a020'));
    r(c, x + 1, y + 5, 1, 4, k('#1d1d24')); r(c, x + 10, y + 5, 1, 4, k('#1d1d24'));
  } else if (tipo === 'sinal') {
    r(c, x, y + 11, 12, 1, k('#5a4a32'));
    [[1, 6], [4, 3], [7, 8], [10, 5]].forEach(([dx, h]) => r(c, x + dx, y + 11 - h, 2, h, k('#3e8e5a')));
    [[0, 6], [3, 3], [6, 5], [9, 1]].forEach(([dx, dy]) => r(c, x + dx + 1, y + dy, 2, 1, k('#d9482f')));
  } else if (tipo === 'leme') {
    const cx = x + 6, cy = y + 6;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 - Math.PI / 2; for (let t = 2; t <= 6; t++) r(c, Math.round(cx + Math.cos(a) * t), Math.round(cy + Math.sin(a) * t), 1, 1, k('#2f6fb3')); }
    r(c, cx - 1, cy - 1, 3, 3, k('#2f6fb3'));
  } else {
    r(c, x, y + 1, 12, 10, k('#1d1d24')); r(c, x + 1, y + 2, 10, 8, k('#0d2a1c'));
    escrever(c, '>_', x + 2, y + 3, k('#3ef0c0'));
  }
}

/** pinta o certificado em (0,0), CERT_W×CERT_H pixels de arte */
/** o emissor numa linha só: se não couber, corta nas palavras (sem deixar "de" pendurado) */
export function linhaDoEmissor(emissor: string, w = 96): string {
  const l = quebrar(emissor, w);
  if (l.length === 1) return l[0];
  return l[0].replace(/\s+(de|do|da|dos|das|e)$/i, '');
}

export function pintarCertificado(c: Ctx, d: DadosCert, obtido: boolean) {
  const cor = obtido ? corDoEmissor(d.emissor) : '#8d877c';
  const papel = obtido ? '#f3e7c9' : '#d9d4ca', tinta = obtido ? '#3a2a14' : '#8d877c';
  r(c, 0, 0, CERT_W, CERT_H, papel);
  // fibras do papel (sempre as mesmas para o mesmo certificado)
  let h = hash(d.id);
  for (let i = 0; i < 70; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; r(c, h % CERT_W, (h >>> 8) % CERT_H, 1, 1, obtido ? '#e6d6b0' : '#cfc9be'); }
  // moldura: a grossa na cor do emissor, a fina pontilhada por dentro, losangos nos cantos
  r(c, 0, 0, CERT_W, 2, cor); r(c, 0, CERT_H - 2, CERT_W, 2, cor); r(c, 0, 0, 2, CERT_H, cor); r(c, CERT_W - 2, 0, 2, CERT_H, cor);
  for (let x = 5; x < CERT_W - 5; x += 2) { r(c, x, 4, 1, 1, cor); r(c, x, CERT_H - 5, 1, 1, cor); }
  for (let y = 5; y < CERT_H - 5; y += 2) { r(c, 4, y, 1, 1, cor); r(c, CERT_W - 5, y, 1, 1, cor); }
  for (const [x, y] of [[3, 3], [CERT_W - 6, 3], [3, CERT_H - 6], [CERT_W - 6, CERT_H - 6]]) { r(c, x + 1, y, 1, 3, cor); r(c, x, y + 1, 3, 1, cor); }

  const centro = (s: string, y: number, tom: string) => escrever(c, s, Math.round((CERT_W - larguraTexto(s)) / 2), y, tom);
  centro('CERTIFICADO', 8, cor);
  r(c, CERT_W / 2 - 16, 15, 32, 1, cor);
  centro(obtido ? linhaDoEmissor(d.emissor) : 'TRANCADO', 18, obtido ? '#7a6440' : tinta);
  const linhas = obtido ? quebrar(d.titulo, 92).slice(0, 3) : ['???'];
  linhas.forEach((l, i) => centro(l, 28 + i * 7, tinta));

  icone(c, assunto(d), 10, CERT_H - 23, !obtido);
  // a assinatura (um rabisco) e o dia
  const sy = CERT_H - 15;
  for (let x = 0; x < 26; x++) r(c, 32 + x, sy + Math.round(Math.sin(x * 0.9) * 1.5 + Math.sin(x * 0.37) * 1.2), 1, 1, obtido ? '#2a3a7a' : '#a8a295');
  r(c, 28, sy + 3, 46, 1, tinta);
  // cabe até x=83: depois vêm as fitas do selo
  const assina = obtido ? (d.dia && d.dia >= 100 ? `DIA ${d.dia}` : `MARCAO${d.dia ? ' DIA ' + d.dia : ''}`) : 'NA PROVA';
  escrever(c, assina, 28, sy + 5, obtido ? '#7a6440' : tinta);
  // o selo com a sigla, com as fitas
  const sx = CERT_W - 22, scy = CERT_H - 22, raio = 12;
  r(c, sx - 6, scy + 6, 4, 12, obtido ? '#b33a2f' : '#a8a295'); r(c, sx + 3, scy + 6, 4, 12, obtido ? '#b33a2f' : '#a8a295');
  r(c, sx - 6, scy + 17, 2, 1, papel); r(c, sx + 5, scy + 17, 2, 1, papel);
  for (let y = -raio; y <= raio; y++) for (let x = -raio; x <= raio; x++) {
    const d2 = x * x + y * y;
    if (d2 <= raio * raio) r(c, sx + x, scy + y, 1, 1, d2 > (raio - 2) * (raio - 2) ? (obtido ? '#8a6a1a' : '#7d776c') : obtido ? '#d9a93a' : '#b3ada2');
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; r(c, Math.round(sx + Math.cos(a) * (raio - 1)), Math.round(scy + Math.sin(a) * (raio - 1)), 1, 1, obtido ? '#f6d77a' : '#c9c3b6'); }
  const sig = obtido ? d.sigla : '?';
  escrever(c, sig, Math.round(sx - larguraTexto(sig) / 2) + 1, scy - 2, obtido ? '#5a3e0a' : '#6d675c');
}

/** um PNG ampliado (para baixar e postar) */
export function pngDoCertificado(d: DadosCert, escala = 6): string {
  const base = document.createElement('canvas'); base.width = CERT_W; base.height = CERT_H;
  pintarCertificado(base.getContext('2d')!, d, true);
  const g = document.createElement('canvas'); g.width = CERT_W * escala; g.height = CERT_H * escala;
  const c = g.getContext('2d')!; c.imageSmoothingEnabled = false; c.drawImage(base, 0, 0, g.width, g.height);
  return g.toDataURL('image/png');
}
