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

function compose(layers: string[], outfit: OutfitId): ImageData {
  const key = outfit + '|' + layers.join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const pal: Record<string, string> = { ...PALETTE, ...OUTFITS[outfit] };
  const grid: string[] = new Array(W * H).fill('.');
  for (const name of layers) {
    const l = LAYERS[name];
    if (!l) continue;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = l[y][x]; if (ch !== '.') grid[y * W + x] = ch; }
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
function frame(mood: Mood, talking: boolean, tick: number, blink: boolean, outfit: OutfitId) {
  let arm = 'arm_down', eyes = 'open', mouth = 'closed', mug = true, dy = tick % 16 < 8 ? 0 : 1;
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
    default: mouth = 'smirk';
  }
  if (talking) mouth = mood === 'celebrate' ? (tick % 2 ? 'big' : 'open') : ['open', 'closed', 'big', 'smirk'][tick % 4];
  if (blink && !['sleep', 'facepalm', 'happy'].includes(mood) && eyes !== 'happy') eyes = 'closed';
  const handOnFace = arm === 'arm_palm';
  const layers = [
    'body', ...ACCESSORY[outfit], ...(mug ? ['mug'] : []), ...(handOnFace ? [] : [arm]),
    'head', 'hair', 'beard', 'eyes_' + eyes, 'glasses', 'mouth_' + mouth, ...(handOnFace ? [arm] : []),
    ...(outfit === 'astronauta' ? ['helmet'] : []),
  ];
  return { layers, dy };
}

export function PixelMarcao({ mood, talking, outfit, scale = 3, still }: { mood: Mood; talking: boolean; outfit: OutfitId; scale?: number; still?: boolean }) {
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

  const { layers, dy } = frame(mood, talking, tick, blink, outfit);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(compose(layers, outfit), 0, 0);
  }, [layers.join(','), outfit]);

  return (
    <canvas ref={ref} width={W} height={H} className="px-marcao"
      style={{ width: W * scale, height: H * scale, transform: `translateY(${dy * scale}px)` }} />
  );
}
