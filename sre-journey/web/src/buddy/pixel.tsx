// O Marcão em pixel art, animado quadro a quadro. As camadas vêm de
// tools/sprites.py; aqui elas são compostas por pose, ganham a cor da roupa e
// um contorno preto automático, e vão para um <canvas> ampliado sem borrar.
import { useEffect, useRef, useState } from 'react';
import { CANECAS, CHAPEUS, H, LAYERS, OUTFITS, PALETTE, W } from './sprites.gen';
import type { CanecaId, ChapeuId, Mood, OutfitId } from './store';

const OUTLINE = [20, 12, 8];
const cache = new Map<string, ImageData>();

function hex(c: string): [number, number, number] {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

// rosto vermelho conforme a raiva (0 a 3)
const FLUSH: Record<number, Record<string, string>> = {
  2: { S: '#f0a37f', s: '#cf7650' },
  3: { S: '#ec7f68', s: '#c4523f' },
};

export type Look = { caneca?: CanecaId; chapeu?: ChapeuId };

/** Camadas no formato "nome" ou "nome@dy" (deslocada dy pixels para baixo). */
function compose(layers: string[], outfit: OutfitId, anger = 0, look: Look = {}): ImageData {
  const key = outfit + '|' + anger + '|' + (look.caneca ?? '') + (look.chapeu ?? '') + '|' + layers.join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const pal: Record<string, string> = {
    ...PALETTE, ...OUTFITS[outfit], ...(CANECAS[look.caneca ?? 'padrao'] ?? {}),
    ...(look.chapeu && look.chapeu !== 'nenhum' ? CHAPEUS[look.chapeu] : {}), ...(FLUSH[anger] ?? {}),
  };
  const grid: string[] = new Array(W * H).fill('.');
  for (const spec of layers) {
    const [name, off] = spec.split('@');
    const l = LAYERS[name];
    if (!l) continue;
    const dy = Number(off ?? 0);
    for (let y = 0; y < H; y++) {
      const ty = y + dy;
      if (ty < 0 || ty >= H) continue;
      for (let x = 0; x < W; x++) { const ch = l[y][x]; if (ch !== '.') grid[ty * W + x] = ch; }
    }
  }
  const img = new ImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, ch = grid[i];
    let rgb: [number, number, number] | null = null;
    if (ch !== '.') rgb = hex(pal[ch] ?? '#ff00ff');
    else if ((x > 0 && grid[i - 1] !== '.') || (x < W - 1 && grid[i + 1] !== '.') || (y > 0 && grid[i - W] !== '.') || (y < H - 1 && grid[i + W] !== '.')) rgb = OUTLINE as [number, number, number];
    if (rgb) { img.data.set([...rgb, 255], i * 4); }
  }
  if (cache.size > 600) cache.clear();
  cache.set(key, img);
  return img;
}

const ACCESSORY: Record<OutfitId, string[]> = { moletom: ['badge'], plantao: ['pager'], dourada: ['collar'], astronauta: ['patch'] };

/** Os tiques de quando ele está à toa. Cada um dura `len` tiques de 220 ms. */
export type Tecla = 'e' | 'd' | 'pronta';
const TECLA_EM = new Set<Mood>(['idle', 'typing', 'think', 'point', 'smug', 'roll', 'annoyed', 'angry', 'suspicious', 'tired', 'blush', 'sad', 'yawn']);
export type Fidget = 'look' | 'glasses' | 'scratch' | 'phone' | 'stretch' | 'sip' | 'tap' | 'type';
const FIDGET_LEN: Record<Fidget, number> = { look: 14, glasses: 6, scratch: 10, phone: 22, stretch: 10, sip: 9, tap: 14, type: 26 };
const FIDGETS = Object.keys(FIDGET_LEN) as Fidget[];

/** A boca da letra que ele está "dizendo" agora (lip sync pelo texto do balão). */
export function viseme(ch: string | undefined): string {
  if (!ch) return 'closed';
  const c = ch.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if ('a'.includes(c)) return 'big';
  if ('ei'.includes(c)) return 'ee';
  if ('ou'.includes(c)) return 'o';
  if ('mbp'.includes(c)) return 'press';
  if (/[a-z0-9]/.test(c)) return 'open';
  return 'closed';
}

// Gestos de quem está explicando: troca a cada ~1,3 s de fala.
const EXPLAIN = ['arm_open', 'arm_down', 'arm_index', 'arm_count1', 'arm_count2', 'arm_count3', 'arm_open', 'arm_down'];

type FrameIn = {
  mood: Mood; talking: boolean; tick: number; blink: boolean; outfit: OutfitId; anger: number;
  fidget: Fidget | null; ft: number; mouthOf?: string; gaze?: string | null; hat: boolean;
  /** teclando junto com o jogador: a mão que desce, ou as duas esperando */
  tecla?: Tecla | null;
};

/** Escolhe as camadas do quadro: pose + roupa + tique do relógio. */
function frame({ mood, talking, tick, blink, outfit, anger, fidget, ft, mouthOf, gaze, hat, tecla }: FrameIn) {
  let arm = 'arm_down', eyes = 'open', mouth = 'closed', mug = true, dy = tick % 16 < 8 ? 0 : 1, dx = 0;
  const extra: string[] = [];
  let front: string[] = [];
  let lip = talking; // boca segue o texto
  switch (mood) {
    case 'wave': arm = Math.floor(tick / 2) % 2 ? 'arm_wave1' : 'arm_wave2'; eyes = 'happy'; mouth = 'smirk'; break;
    case 'celebrate': arm = 'arm_up'; eyes = tick % 8 < 4 ? 'star' : 'happy'; mouth = 'grin'; lip = false; dy = [0, -2, -4, -2][tick % 4]; break;
    case 'shock': arm = 'arm_up'; eyes = tick % 6 < 4 ? 'pop' : 'wide'; mouth = talking ? 'o' : 'jaw'; lip = false; extra.push('bang'); if (tick % 6 >= 3) extra.push('drop'); dy = tick % 4 < 2 ? -2 : 0; break;
    case 'think': arm = 'arm_chin'; eyes = 'up'; mouth = 'flat'; break;
    case 'point': arm = 'arm_point'; eyes = 'open'; mouth = 'smirk'; break;
    case 'smug': arm = 'arm_crossed'; mug = false; eyes = 'smug'; mouth = 'smirk'; break;
    case 'roll': arm = 'arm_crossed'; mug = false; eyes = 'roll'; mouth = 'flat'; break;
    case 'facepalm': arm = 'arm_palm'; eyes = 'closed'; mouth = 'wavy'; extra.push('drop'); break;
    case 'sleep': eyes = 'closed'; mouth = 'o'; dy = tick % 24 < 12 ? 0 : 1; lip = false; break;
    case 'annoyed': // impaciente: alterna entre olhar o relógio e cruzar os braços batendo o pé
      if (tick % 40 < 14) { arm = 'arm_watch'; eyes = 'down'; extra.push('watch'); } else { arm = 'arm_crossed'; mug = false; eyes = 'angry'; }
      mouth = 'flat'; dy = tick % 4 < 2 ? 0 : 1;
      if (talking) { arm = tick % 24 < 12 ? 'arm_index' : 'arm_open'; mug = true; }
      break;
    case 'angry': // bronca: punho sacudindo quando fala, braços cruzados quando cala
      eyes = 'angry'; mouth = 'grit';
      if (talking) { arm = tick % 4 < 2 ? 'arm_fist1' : 'arm_fist2'; dy = tick % 4 < 2 ? 0 : -1; }
      else { arm = 'arm_crossed'; mug = false; }
      break;
    case 'furious': // dedo na cara e pé batendo, com poeira
      eyes = 'angry'; mouth = tick % 4 < 2 ? 'grit' : 'big'; mug = false;
      arm = talking ? (tick % 2 ? 'arm_jab1' : 'arm_jab2') : tick % 6 < 3 ? 'arm_fist1' : 'arm_fist2';
      dy = tick % 4 === 0 ? -2 : 0; if (tick % 4 === 1) extra.push('puff'); dx = tick % 2 ? 1 : -1;
      break;
    case 'suspicious': arm = 'arm_magnify'; eyes = 'squint'; mouth = 'flat'; front = ['arm_magnify', 'lens']; break;
    case 'yawn': eyes = 'closed'; mouth = 'yawn'; dy = 1; lip = false; break;
    case 'drink': eyes = 'closed'; mouth = 'closed'; mug = false; front = ['mug_drink']; lip = false; break;
    case 'dangle': arm = 'arm_up'; eyes = 'wide'; mouth = 'o'; extra.push('sweat'); dx = tick % 4 < 2 ? 1 : -1; dy = 0; break;
    case 'tired': eyes = 'tired'; mouth = 'flat'; break;
    case 'thumbs': arm = 'arm_thumb'; eyes = tick % 12 < 9 ? 'happy' : 'wink'; mouth = 'smirk'; dy = tick % 8 < 4 ? 0 : -1; break;
    case 'shrug': arm = 'arm_shrug'; mug = false; extra.push('arm_shrug_r'); eyes = 'up'; mouth = 'flat'; dy = tick % 6 < 3 ? -1 : 0; break;
    case 'laugh': eyes = 'laugh'; mouth = tick % 2 ? 'laugh' : 'big'; extra.push(tick % 4 < 2 ? 'tears1' : 'tears2'); dy = tick % 2 ? -1 : 0; dx = tick % 4 < 2 ? 1 : -1; lip = false; break;
    case 'dizzy': eyes = 'spiral'; mouth = tick % 6 < 3 ? 'o' : 'wavy'; dx = [0, 1, 1, 0, -1, -1][tick % 6]; extra.push('sweat'); lip = false; break;
    case 'dance': { // braço pra cima de cada lado, no ritmo
      mug = false; eyes = 'happy'; mouth = tick % 4 < 2 ? 'big' : 'smirk';
      const p = tick % 4; arm = p < 2 ? 'arm_wave1' : 'arm_down'; extra.push(p < 2 ? 'arm_r_down' : 'arm_r_wave');
      dy = [0, -2, 0, -2][p]; dx = p < 2 ? -1 : 1; lip = false; break;
    }
    case 'blush': eyes = tick % 10 < 6 ? 'heart' : 'happy'; mouth = 'smirk'; extra.push('blush'); dy = tick % 8 < 4 ? 0 : 1; break;
    case 'sad': eyes = 'sad'; mouth = 'sad'; dy = 1; break;
    case 'typing': arm = tick % 2 ? 'arm_type1' : 'arm_type2'; mug = false; eyes = 'down'; mouth = 'flat'; dy = 0; break;
    default: { // idle: explica com as mãos quando fala; à toa, faz os tiques
      mouth = 'smirk';
      if (talking) { arm = EXPLAIN[Math.floor(tick / 12) % EXPLAIN.length]; eyes = Math.floor(tick / 12) % 3 === 2 ? 'wide' : 'open'; break; }
      switch (fidget) {
        case 'look': eyes = ft < 5 ? 'left' : ft < 10 ? 'right' : 'open'; break;
        case 'glasses': arm = 'arm_glasses'; front = [arm]; eyes = 'closed'; mouth = 'flat'; break;
        case 'scratch': arm = ft % 2 ? 'arm_scratch1' : 'arm_scratch2'; front = [arm]; eyes = 'up'; mouth = 'flat'; break;
        case 'phone': arm = 'arm_phone'; eyes = 'down'; extra.push('phone'); if (ft % 8 < 2) extra.push('phone_lit'); mouth = ft > 15 ? 'smirk' : 'flat'; break;
        case 'stretch': arm = 'arm_up'; mug = false; extra.push('arm_stretch_r'); eyes = 'closed'; mouth = ft > 3 && ft < 8 ? 'yawn' : 'flat'; dy = -1; break;
        case 'sip': mug = false; front = ['mug_drink']; eyes = 'closed'; mouth = 'closed'; break;
        case 'type': arm = ft % 2 ? 'arm_type1' : 'arm_type2'; mug = false; eyes = ft % 9 < 7 ? 'down' : 'open'; mouth = ft > 20 ? 'smirk' : 'flat'; break;
        case 'tap': arm = 'arm_watch'; extra.push('watch'); eyes = ft < 7 ? 'down' : 'roll'; mouth = 'flat'; dy = ft % 2; break;
      }
    }
  }
  // teclando junto: só nas poses calmas (comemorar, susto, dança... ganham da tecla)
  if (tecla && TECLA_EM.has(mood)) {
    arm = tecla === 'e' ? 'arm_tecla_e' : tecla === 'd' ? 'arm_tecla_d' : 'arm_tecla';
    mug = false; front = []; dx = 0;
    if (tecla !== 'pronta') { dy = 1; dx = tecla === 'e' ? -1 : 1; } // o corpo vai junto na pancada
    for (const x of ['watch', 'phone', 'phone_lit', 'arm_stretch_r', 'arm_shrug_r', 'arm_r_down', 'arm_r_wave', 'lens']) { const i = extra.indexOf(x); if (i >= 0) extra.splice(i, 1); }
    if (['open', 'left', 'right', 'up', 'smug'].includes(eyes)) eyes = 'down';
  }
  if (lip && mood !== 'furious') {
    const v = mouthOf ?? ['open', 'closed', 'big', 'smirk'][tick % 4];
    mouth = anger >= 2 || mood === 'angry' ? (v === 'closed' || v === 'press' ? 'grit' : 'big') : v;
  }
  if (gaze && !talking && (eyes === 'open' || eyes === 'smug')) eyes = gaze;
  if (anger >= 2) extra.push('vein');
  if (anger >= 3) extra.push(tick % 4 < 2 ? 'steam1' : 'steam2');
  if (anger >= 3 && !dx) dx = tick % 3 === 0 ? 1 : 0;
  if (blink && !['sleep', 'facepalm'].includes(mood) && !['happy', 'closed', 'wink', 'laugh', 'spiral', 'pop', 'heart', 'star'].includes(eyes)) eyes = 'closed';
  if (arm === 'arm_palm') front = [arm];
  const helmet = outfit === 'astronauta';
  const layers = [
    'body', ...ACCESSORY[outfit], ...(mug ? ['mug'] : []), ...(front.includes(arm) ? [] : [arm]),
    'head', 'hair', 'beard', 'glasses', 'eyes_' + eyes, 'mouth_' + mouth, ...(hat && !helmet ? ['$hat'] : []), ...front, ...extra,
    ...(helmet ? ['helmet'] : []),
  ];
  return { layers, dy, dx };
}

// Entrada: o container cai, quica, solta poeira, abre, e ele sobe lá de
// dentro acenando. Saída: o contrário, e o container vai embora para cima.
export const INTRO_FRAMES = 30, OUTRO_FRAMES = 24;
const at = (ls: string[], dy: number) => ls.map((l) => `${l}@${dy}`);
function scene(kind: 'enter' | 'exit', step: number, outfit: OutfitId) {
  const me = (arm: string, eyes: string, mouth: string) =>
    ['body', ...ACCESSORY[outfit], 'mug', arm, 'head', 'hair', 'beard', 'glasses', 'eyes_' + eyes, 'mouth_' + mouth, ...(outfit === 'astronauta' ? ['helmet'] : ['$hat'])];
  if (kind === 'enter') {
    if (step < 8) return ['box_closed'];
    if (step < 12) return ['box_closed', 'dust'];
    if (step < 14) return ['box_open'];
    if (step < 22) return ['box_open', ...at(me('arm_down', 'wide', 'o'), 22 - (step - 14) * 3), 'box_front'];
    if (step < 26) return ['box_open', ...me(step % 2 ? 'arm_wave1' : 'arm_wave2', 'happy', 'big'), 'box_front'];
    return me(step % 2 ? 'arm_wave1' : 'arm_wave2', 'happy', 'smirk');
  }
  if (step < 4) return ['box_open', ...me('arm_wave1', 'happy', 'smirk'), 'box_front'];
  if (step < 12) return ['box_open', ...at(me('arm_up', 'closed', 'smirk'), (step - 4) * 3), 'box_front'];
  return ['box_closed'];
}

export function PixelMarcao({ mood, talking, outfit, scale = 3, still, anger = 0, play, onDone, look = {}, mouthOf, gaze, fidgets, tecla }: {
  mood: Mood; talking: boolean; outfit: OutfitId; scale?: number; still?: boolean; anger?: number;
  play?: 'enter' | 'exit' | null; onDone?: () => void; look?: Look; mouthOf?: string;
  gaze?: string | null; fidgets?: boolean; tecla?: Tecla | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const [blink, setBlink] = useState(false);
  const fid = useRef<{ k: Fidget | null; at: number; next: number }>({ k: null, at: 0, next: 18 });

  useEffect(() => {
    if (still) return;
    const fast = talking || ['wave', 'celebrate', 'shock', 'furious', 'angry', 'dangle', 'laugh', 'dance', 'dizzy', 'typing'].includes(mood);
    const t = setInterval(() => setTick((n) => n + 1), fast ? 110 : 220);
    return () => clearInterval(t);
  }, [talking, mood, still]);
  useEffect(() => {
    if (still) return;
    let t = 0;
    const loop = () => { t = window.setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 140); loop(); }, 2500 + Math.random() * 3500); };
    loop();
    return () => clearTimeout(t);
  }, [still]);

  // tiques de quem está à toa: um a cada 5 a 11 s, nunca o mesmo duas vezes
  const f0 = fid.current;
  const idle = fidgets && !still && !play && mood === 'idle' && !talking;
  if (!idle) { if (f0.k) { f0.k = null; } f0.next = tick + 24; }
  else if (f0.k && tick - f0.at >= FIDGET_LEN[f0.k]) { f0.k = null; f0.next = tick + 22 + Math.floor(Math.random() * 28); }
  else if (!f0.k && tick >= f0.next) {
    const opts = FIDGETS.filter((k) => k !== f0.k);
    f0.k = opts[Math.floor(Math.random() * opts.length)]; f0.at = tick;
  }
  const ft = f0.k ? tick - f0.at : 0;

  // entrada/saída: um quadro a cada 80 ms
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!play) return;
    setStep(0);
    const total = play === 'enter' ? INTRO_FRAMES : OUTRO_FRAMES;
    let n = 0;
    const t = setInterval(() => { n++; setStep(n); if (n >= total) { clearInterval(t); onDone?.(); } }, 80);
    return () => clearInterval(t);
  }, [play]);

  const hat = !!look.chapeu && look.chapeu !== 'nenhum';
  const f = frame({ mood, talking, tick, blink, outfit, anger, fidget: tecla ? null : f0.k, ft, mouthOf, gaze, hat, tecla });
  const hatLayer = 'hat_' + look.chapeu;
  const layers = (play ? scene(play, step, outfit) : f.layers).map((l) => (l === '$hat' ? hatLayer : l.startsWith('$hat@') ? hatLayer + l.slice(4) : l));
  const lvl = play ? 0 : anger;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(compose(layers, outfit, lvl, look), 0, 0);
  }, [layers.join(','), outfit, lvl, look.caneca, look.chapeu]);

  // a queda e a subida do container são deslocamentos da tela inteira
  let ty = play ? 0 : f.dy * scale, tx = play ? 0 : f.dx * scale;
  if (play === 'enter' && step < 8) ty = -innerHeight * Math.pow(1 - step / 8, 2);
  if (play === 'enter' && step >= 8 && step < 12) { ty = [-10, 0, -4, 0][step - 8]; tx = [2, -2, 1, 0][step - 8]; }
  if (play === 'exit' && step >= 14) ty = -innerHeight * Math.pow((step - 14) / 10, 2);
  return (
    <canvas ref={ref} width={W} height={H} className="px-marcao" data-fidget={f0.k ?? undefined}
      style={{ width: W * scale, height: H * scale, transform: `translate(${tx}px, ${ty}px)` }} />
  );
}
