// O Marcão em pixel art, animado quadro a quadro. As camadas vêm de
// tools/sprites.py; aqui elas são compostas por pose, ganham a cor da roupa e
// um contorno preto automático, e vão para um <canvas> ampliado sem borrar.
import { useEffect, useRef, useState } from 'react';
import { H, LAYERS, OUTFITS, PALETTE, W } from './sprites.gen';
import type { Mood, OutfitId } from './store';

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

/** Camadas no formato "nome" ou "nome@dy" (deslocada dy pixels para baixo). */
function compose(layers: string[], outfit: OutfitId, anger = 0): ImageData {
  const key = outfit + '|' + anger + '|' + layers.join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const pal: Record<string, string> = { ...PALETTE, ...OUTFITS[outfit], ...(FLUSH[anger] ?? {}) };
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
  cache.set(key, img);
  return img;
}

const ACCESSORY: Record<OutfitId, string[]> = { moletom: ['badge'], plantao: ['pager'], dourada: ['collar'], astronauta: ['patch'] };

/** Escolhe as camadas do quadro: pose + roupa + tique do relógio. */
function frame(mood: Mood, talking: boolean, tick: number, blink: boolean, outfit: OutfitId, anger: number) {
  let arm = 'arm_down', eyes = 'open', mouth = 'closed', mug = true, dy = tick % 16 < 8 ? 0 : 1, dx = 0;
  const extra: string[] = [];
  let front: string[] = [];
  switch (mood) {
    case 'wave': arm = Math.floor(tick / 2) % 2 ? 'arm_wave1' : 'arm_wave2'; eyes = 'happy'; mouth = 'smirk'; break;
    case 'celebrate': arm = 'arm_up'; eyes = 'happy'; mouth = 'big'; dy = [0, -2, -4, -2][tick % 4]; break;
    case 'shock': arm = 'arm_up'; eyes = 'wide'; mouth = 'o'; dy = tick % 4 < 2 ? -2 : 0; break;
    case 'think': arm = 'arm_chin'; eyes = 'up'; mouth = 'flat'; break;
    case 'point': arm = 'arm_point'; eyes = 'open'; mouth = 'smirk'; break;
    case 'smug': arm = 'arm_crossed'; mug = false; eyes = 'smug'; mouth = 'smirk'; break;
    case 'roll': arm = 'arm_crossed'; mug = false; eyes = 'roll'; mouth = 'flat'; break;
    case 'facepalm': arm = 'arm_palm'; eyes = 'closed'; mouth = 'flat'; break;
    case 'sleep': eyes = 'closed'; mouth = 'o'; dy = tick % 24 < 12 ? 0 : 1; break;
    case 'annoyed': // impaciente: alterna entre olhar o relógio e cruzar os braços batendo o pé
      if (tick % 40 < 14) { arm = 'arm_watch'; eyes = 'down'; extra.push('watch'); } else { arm = 'arm_crossed'; mug = false; eyes = 'angry'; }
      mouth = 'flat'; dy = tick % 4 < 2 ? 0 : 1; break;
    case 'angry': arm = 'arm_crossed'; mug = false; eyes = 'angry'; mouth = 'grit'; break;
    case 'furious': arm = tick % 6 < 3 ? 'arm_up' : 'arm_crossed'; mug = arm !== 'arm_crossed'; eyes = 'angry'; mouth = tick % 4 < 2 ? 'grit' : 'big'; dx = tick % 2 ? 1 : -1; break;
    case 'suspicious': arm = 'arm_magnify'; eyes = 'squint'; mouth = 'flat'; front = ['arm_magnify', 'lens']; break;
    case 'yawn': eyes = 'closed'; mouth = 'yawn'; dy = 1; break;
    case 'drink': eyes = 'closed'; mouth = 'closed'; mug = false; front = ['mug_drink']; break;
    case 'dangle': arm = 'arm_up'; eyes = 'wide'; mouth = 'o'; extra.push('sweat'); dx = tick % 4 < 2 ? 1 : -1; dy = 0; break;
    case 'tired': eyes = 'tired'; mouth = 'flat'; break;
    default: mouth = 'smirk';
  }
  if (talking && mood !== 'drink' && mood !== 'yawn') {
    mouth = mood === 'celebrate' ? (tick % 2 ? 'big' : 'open')
      : anger >= 2 || mood === 'angry' || mood === 'furious' ? (tick % 2 ? 'grit' : 'big')
      : ['open', 'closed', 'big', 'smirk'][tick % 4];
  }
  if (anger >= 2) extra.push('vein');
  if (anger >= 3) extra.push(tick % 4 < 2 ? 'steam1' : 'steam2');
  if (anger >= 3 && !dx) dx = tick % 3 === 0 ? 1 : 0;
  if (blink && !['sleep', 'facepalm', 'happy'].includes(mood) && eyes !== 'happy') eyes = 'closed';
  const handOnFace = arm === 'arm_palm';
  if (handOnFace) front = [arm];
  const layers = [
    'body', ...ACCESSORY[outfit], ...(mug ? ['mug'] : []), ...(front.length ? [] : [arm]),
    'head', 'hair', 'beard', 'eyes_' + eyes, 'glasses', 'mouth_' + mouth, ...front, ...extra,
    ...(outfit === 'astronauta' ? ['helmet'] : []),
  ];
  return { layers, dy, dx };
}

// Entrada: o container cai, quica, solta poeira, abre, e ele sobe lá de
// dentro acenando. Saída: o contrário, e o container vai embora para cima.
export const INTRO_FRAMES = 30, OUTRO_FRAMES = 24;
const at = (ls: string[], dy: number) => ls.map((l) => `${l}@${dy}`);
function scene(kind: 'enter' | 'exit', step: number, outfit: OutfitId) {
  const me = (arm: string, eyes: string, mouth: string) =>
    ['body', ...ACCESSORY[outfit], 'mug', arm, 'head', 'hair', 'beard', 'eyes_' + eyes, 'glasses', 'mouth_' + mouth, ...(outfit === 'astronauta' ? ['helmet'] : [])];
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

export function PixelMarcao({ mood, talking, outfit, scale = 3, still, anger = 0, play, onDone }: {
  mood: Mood; talking: boolean; outfit: OutfitId; scale?: number; still?: boolean; anger?: number;
  play?: 'enter' | 'exit' | null; onDone?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (still) return;
    const fast = talking || mood === 'wave' || mood === 'celebrate' || mood === 'shock';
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

  const f = frame(mood, talking, tick, blink, outfit, anger);
  const layers = play ? scene(play, step, outfit) : f.layers;
  const lvl = play ? 0 : anger;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(compose(layers, outfit, lvl), 0, 0);
  }, [layers.join(','), outfit, lvl]);

  // a queda e a subida do container são deslocamentos da tela inteira
  let ty = play ? 0 : f.dy * scale, tx = play ? 0 : f.dx * scale;
  if (play === 'enter' && step < 8) ty = -innerHeight * Math.pow(1 - step / 8, 2);
  if (play === 'enter' && step >= 8 && step < 12) { ty = [-10, 0, -4, 0][step - 8]; tx = [2, -2, 1, 0][step - 8]; }
  if (play === 'exit' && step >= 14) ty = -innerHeight * Math.pow((step - 14) / 10, 2);
  return (
    <canvas ref={ref} width={W} height={H} className="px-marcao"
      style={{ width: W * scale, height: H * scale, transform: `translate(${tx}px, ${ty}px)` }} />
  );
}
