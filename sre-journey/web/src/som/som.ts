// O som do jogo, todo sintetizado aqui (WebAudio): nenhum arquivo de áudio,
// nada de terceiros. O acorde de ligar é original: quatro pads quentes que
// abrem em leque e um brilho no topo. A trilha é um lo-fi gerado na hora,
// com acordes de piano elétrico, baixo e uma bateria macia, que nunca repete
// igual. O navegador só deixa tocar depois de um clique: por isso a intro
// começa num botão de ligar.

let ctx: AudioContext | null = null;
let mestre: GainNode | null = null;
let musicaGain: GainNode | null = null;

const VOL_KEY = 'sj-volume';
export type Volumes = { geral: number; musica: number; efeitos: number };
export function volumes(): Volumes {
  try { return { geral: 0.8, musica: 0.45, efeitos: 0.8, ...JSON.parse(localStorage.getItem(VOL_KEY) ?? '{}') }; } catch { return { geral: 0.8, musica: 0.45, efeitos: 0.8 }; }
}
export function setVolumes(v: Partial<Volumes>) {
  const n = { ...volumes(), ...v };
  localStorage.setItem(VOL_KEY, JSON.stringify(n));
  if (ctx && mestre && musicaGain) {
    mestre.gain.setTargetAtTime(n.geral, ctx.currentTime, 0.1);
    musicaGain.gain.setTargetAtTime(musicaAbafada ? 0 : n.musica, ctx.currentTime, 0.3);
  }
}

function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    mestre = ctx.createGain(); mestre.gain.value = volumes().geral;
    // um compressor leve segura os picos (vários pads juntos)
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    mestre.connect(comp).connect(ctx.destination);
    musicaGain = ctx.createGain(); musicaGain.gain.value = 0; musicaGain.connect(mestre);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Um pad: dois osciladores levemente desafinados, filtro abrindo, envelope lento. */
function pad(midi: number, t0: number, dur: number, vol: number, destino: AudioNode, brilho = 2400) {
  const a = audio();
  const g = a.createGain();
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
  f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(brilho, t0 + dur * 0.45);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.6, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  for (const [tipo, det] of [['sawtooth', -7], ['triangle', 6]] as const) {
    const o = a.createOscillator(); o.type = tipo; o.frequency.value = hz(midi); o.detune.value = det;
    o.connect(f); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  f.connect(g).connect(destino);
}

/** Um eco simples: dá espaço aos pads sem precisar de reverb pesado. */
function eco(destino: AudioNode, tempo = 0.28, volta = 0.32): AudioNode {
  const a = audio();
  const entrada = a.createGain();
  const d = a.createDelay(1); d.delayTime.value = tempo;
  const fb = a.createGain(); fb.gain.value = volta;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  entrada.connect(destino);
  entrada.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(destino);
  return entrada;
}

/** O acorde de ligar (~4 s): leque de pads em Ré maior com nona, e um brilho. */
export function acordeDeLigar() {
  const a = audio();
  const t = a.currentTime + 0.05;
  const v = volumes().efeitos;
  const saida = eco(mestre!, 0.33, 0.35);
  // as notas entram uma a uma, de baixo para cima
  [[50, 0], [57, 0.16], [62, 0.3], [66, 0.44], [69, 0.62], [76, 0.95]].forEach(([n, d], i) => pad(n, t + d, 4.2 - d, (i < 4 ? 0.09 : 0.06) * v, saida, i < 4 ? 2000 : 4200));
  // o brilho: um sino curto lá em cima
  [[81, 1.0], [86, 1.18]].forEach(([n, d]) => {
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.05 * v, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.6);
    o.connect(g).connect(saida); o.start(t + d); o.stop(t + d + 1.7);
  });
}

/** Um clique de interface, curto (para os apps iniciando). */
export function plim(alto = 0) {
  const a = audio(); const t = a.currentTime; const v = volumes().efeitos;
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = hz(84 + alto);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04 * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  o.connect(g).connect(mestre!); o.start(t); o.stop(t + 0.3);
}

// ---------- o terminal retrô: tecla mecânica, botão e o tubo ligando ----------

const RETRO_KEY = 'sj-retro-som';
export const somRetroLigado = () => localStorage.getItem(RETRO_KEY) !== '0';
export const setSomRetro = (on: boolean) => localStorage.setItem(RETRO_KEY, on ? '1' : '0');

let ruidoBuf: AudioBuffer | null = null;
function ruido(a: AudioContext): AudioBuffer {
  if (!ruidoBuf) {
    ruidoBuf = a.createBuffer(1, Math.floor(a.sampleRate * 0.4), a.sampleRate);
    const d = ruidoBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ruidoBuf;
}

/** Um estalo de ruído filtrado: a base da tecla e do botão. */
function estalo(t: number, freq: number, q: number, dur: number, vol: number) {
  const a = audio();
  const s = a.createBufferSource(); s.buffer = ruido(a); s.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(mestre!); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.01);
}

/** Tecla de teclado mecânico antigo: o clique em cima e o baque da tecla no fundo. */
export function tecla(forte = false) {
  if (!somRetroLigado()) return;
  const a = audio(); const t = a.currentTime; const v = volumes().efeitos;
  estalo(t, 2600 + Math.random() * 1400, 3, 0.018, (forte ? 0.5 : 0.32) * v);
  estalo(t + 0.012, 380 + Math.random() * 120, 2, forte ? 0.07 : 0.045, (forte ? 0.4 : 0.22) * v);
}

/** Botão de plástico do monitor. */
export function cliqueRetro() {
  if (!somRetroLigado()) return;
  const a = audio(); const t = a.currentTime; const v = volumes().efeitos;
  estalo(t, 1800, 6, 0.012, 0.45 * v);
  estalo(t + 0.05, 1200, 6, 0.012, 0.3 * v);
}

/** O tubo ligando: o estalo do relé, o zumbido de alta tensão subindo e assentando. */
export function tuboLigando() {
  if (!somRetroLigado()) return;
  const a = audio(); const t = a.currentTime + 0.02; const v = volumes().efeitos;
  estalo(t, 900, 1.5, 0.08, 0.6 * v);
  const o = a.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(15700, t + 0.9);
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012 * v, t + 0.3); g.gain.exponentialRampToValueAtTime(0.003 * v, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  o.connect(lp).connect(g).connect(mestre!); o.start(t); o.stop(t + 2.5);
  const h = a.createOscillator(); h.type = 'sine'; h.frequency.value = 60;
  const gh = a.createGain(); gh.gain.setValueAtTime(0.0001, t); gh.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.15); gh.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  h.connect(gh).connect(mestre!); h.start(t); h.stop(t + 1.3);
}

// ---------- a trilha: lo-fi gerado ----------

// progressões (graus em Ré): ii–V–I–vi e parentes, com sétimas e nonas
const PROGRESSOES = [
  [[52, 55, 59, 62], [57, 61, 64, 67], [50, 54, 57, 61], [59, 62, 66, 69]],
  [[55, 59, 62, 66], [54, 57, 61, 64], [52, 55, 59, 62], [57, 60, 64, 67]],
  [[47, 50, 54, 57], [52, 55, 59, 62], [57, 61, 64, 67], [50, 54, 57, 61]],
];
let tocando = false;
let musicaAbafada = false;
let proximo = 0;
let compasso = 0;
let timer: number | undefined;
const BPM = 76;

function bateria(t: number, tipo: 'bumbo' | 'caixa' | 'chimbal', destino: AudioNode) {
  const a = audio();
  if (tipo === 'bumbo') {
    const o = a.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = a.createGain(); g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(destino); o.start(t); o.stop(t + 0.4);
    return;
  }
  const n = a.createBufferSource();
  const buf = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  n.buffer = buf;
  const f = a.createBiquadFilter(); f.type = tipo === 'caixa' ? 'bandpass' : 'highpass'; f.frequency.value = tipo === 'caixa' ? 1800 : 7000;
  const g = a.createGain(); const dur = tipo === 'caixa' ? 0.18 : 0.05;
  g.gain.setValueAtTime(tipo === 'caixa' ? 0.12 : 0.035 + Math.random() * 0.02, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(destino); n.start(t); n.stop(t + dur + 0.02);
}

function rhodes(midi: number, t: number, dur: number, vol: number, destino: AudioNode) {
  const a = audio();
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = hz(midi);
  const o2 = a.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz(midi) * 2.001; // o "sino" do piano elétrico
  const g2 = a.createGain(); g2.gain.value = 0.25;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); o2.connect(g2).connect(g); g.connect(destino);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}

function agendarCompasso() {
  const a = audio();
  const batida = 60 / BPM;
  const prog = PROGRESSOES[Math.floor(compasso / 8) % PROGRESSOES.length];
  const acorde = prog[compasso % 4];
  const t = proximo;
  const saida = eco(musicaGain!, batida * 0.75, 0.25);
  // acorde: espalhado de leve, como mão humana, às vezes repetido no contratempo
  acorde.forEach((n, i) => rhodes(n, t + i * 0.012 + Math.random() * 0.01, batida * 3.6, 0.05, saida));
  if (Math.random() < 0.5) acorde.slice(1).forEach((n) => rhodes(n, t + batida * 2.5, batida * 1.4, 0.03, saida));
  // baixo: fundamental e quinta
  const baixo = acorde[0] - 12;
  [[0, baixo], [2, Math.random() < 0.5 ? baixo + 7 : baixo]].forEach(([b, n]) => rhodes(n, t + b * batida, batida * 1.6, 0.09, musicaGain!));
  // melodia esparsa: às vezes uma nota da escala por cima
  if (compasso % 2 === 1 && Math.random() < 0.7) {
    const escala = [74, 76, 78, 81, 83, 86];
    const n = escala[Math.floor(Math.random() * escala.length)];
    rhodes(n, t + batida * (1 + Math.floor(Math.random() * 3)) + batida / 2, batida * 1.5, 0.025, saida);
  }
  // bateria macia, com swing no chimbal (entra depois de 2 compassos)
  if (compasso >= 2) {
    for (let b = 0; b < 4; b++) {
      if (b === 0 || (b === 2 && Math.random() < 0.6)) bateria(t + b * batida, 'bumbo', musicaGain!);
      if (b === 1 || b === 3) bateria(t + b * batida, 'caixa', musicaGain!);
      bateria(t + b * batida, 'chimbal', musicaGain!);
      bateria(t + b * batida + batida * 0.62, 'chimbal', musicaGain!);
    }
  }
  proximo += batida * 4;
  compasso++;
  void a;
}

function laco() {
  if (!tocando) return;
  const a = audio();
  while (proximo < a.currentTime + 1.5) agendarCompasso();
  timer = window.setTimeout(laco, 400);
}

export function tocarMusica() {
  const a = audio();
  if (tocando) return;
  tocando = true;
  proximo = a.currentTime + 0.1; compasso = 0;
  musicaGain!.gain.setTargetAtTime(musicaAbafada ? 0 : volumes().musica, a.currentTime, 1.2);
  laco();
}
export function pararMusica() {
  tocando = false;
  if (timer) clearTimeout(timer);
  if (ctx && musicaGain) musicaGain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
}
export const musicaTocando = () => tocando;
/** Abafa a trilha (quando o Spotify da máquina está tocando) sem parar o laço. */
export function abafarMusica(sim: boolean) {
  if (musicaAbafada === sim) return;
  musicaAbafada = sim;
  if (ctx && musicaGain) musicaGain.gain.setTargetAtTime(sim ? 0 : volumes().musica, ctx.currentTime, 0.6);
}

/** O toque da chamada: dois tons, de 2 em 2 s, até alguém atender. Devolve o "parar". */
export function toqueDeChamada(): () => void {
  const a = audio();
  const v = volumes().efeitos;
  const tocar = () => {
    const t = a.currentTime + 0.02;
    [[76, 0], [81, 0.18], [76, 0.5], [81, 0.68]].forEach(([n, d]) => {
      const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(n);
      const g = a.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.07 * v, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16);
      o.connect(g).connect(mestre!); o.start(t + d); o.stop(t + d + 0.2);
    });
  };
  tocar();
  const id = window.setInterval(tocar, 2000);
  return () => clearInterval(id);
}

/** Atendeu / desligou: um bipe curto subindo ou descendo. */
export function bipeChamada(atendeu: boolean) {
  const a = audio(); const t = a.currentTime + 0.02; const v = volumes().efeitos;
  (atendeu ? [72, 79] : [79, 72]).forEach((n, i) => {
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t + i * 0.1); g.gain.exponentialRampToValueAtTime(0.06 * v, t + i * 0.1 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.1 + 0.18);
    o.connect(g).connect(mestre!); o.start(t + i * 0.1); o.stop(t + i * 0.1 + 0.2);
  });
}

// ---------- a fala do Marcão: balbucio sintetizado ----------
// Uma sílaba curta por vez, enquanto o balão escreve: onda dente-de-serra
// grave passando por dois filtros (os formantes da vogal), com envelope de
// ataque rápido. Não é voz de verdade, é o "jeito" de falar dele.
const BALB_KEY = 'sj-balbucio';
export const balbucioLigado = () => localStorage.getItem(BALB_KEY) !== '0';
export const setBalbucio = (on: boolean) => localStorage.setItem(BALB_KEY, on ? '1' : '0');

// formantes (F1, F2) aproximados das vogais do português
const FORMANTES: Record<string, [number, number]> = {
  a: [750, 1250], e: [480, 1850], i: [300, 2200], o: [470, 900], u: [330, 800],
};
const VOGAL: Record<string, string> = { á: 'a', à: 'a', â: 'a', ã: 'a', é: 'e', ê: 'e', í: 'i', ó: 'o', ô: 'o', õ: 'o', ú: 'u' };

/** Uma sílaba. `vogal` vem do texto; `sobe` (0–1) é a entonação: pergunta sobe no fim. */
export function silaba(vogal: string, sobe = 0, forte = false) {
  const v = volumes().efeitos;
  if (!v || !balbucioLigado()) return;
  const a = audio(); const t = a.currentTime + 0.005;
  const vg = VOGAL[vogal] ?? (FORMANTES[vogal] ? vogal : 'a');
  const [f1, f2] = FORMANTES[vg];
  const dur = 0.075 + Math.random() * 0.035;
  const base = 104 * (1 + (Math.random() - 0.5) * 0.16) * (1 + sobe * 0.45);
  const osc = a.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(base * (forte ? 1.12 : 1), t);
  osc.frequency.linearRampToValueAtTime(base * (sobe > 0.5 ? 1.15 : 0.93), t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.16 * v * (forte ? 1.25 : 1), t + 0.012);
  g.gain.setTargetAtTime(0, t + dur * 0.55, 0.022);
  const mistura = a.createGain(); mistura.gain.value = 1;
  for (const [f, q, ganho] of [[f1, 7, 1], [f2, 9, 0.55]] as const) {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const gg = a.createGain(); gg.gain.value = ganho * 3.2;
    osc.connect(bp).connect(gg).connect(mistura);
  }
  // um pouco do grave direto, para não soar só "nasal"
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
  const glp = a.createGain(); glp.gain.value = 0.35;
  osc.connect(lp).connect(glp).connect(mistura);
  mistura.connect(g).connect(mestre!);
  osc.start(t); osc.stop(t + dur + 0.12);
}

/** O que falar quando o balão chega na letra `i` do texto: a próxima vogal, a
 *  entonação (pergunta sobe no fim, exclamação mais forte) ou nada (espaço/pontuação). */
export function silabaDoTexto(texto: string, i: number) {
  const c = texto[i]?.toLowerCase();
  if (!c || !/[a-zà-ú0-9]/.test(c)) return;
  const resto = texto.slice(i, i + 6).toLowerCase();
  const vogal = resto.match(/[aeiouáàâãéêíóôõú]/)?.[0] ?? 'a';
  // fim da frase: olha a pontuação que vem
  const fim = texto.slice(i).match(/^[^.!?]*([.!?])/);
  const dist = fim ? fim[0].length : 99;
  const sobe = fim?.[1] === '?' && dist < 14 ? 1 - dist / 14 : 0;
  silaba(vogal, sobe, fim?.[1] === '!' && dist < 10);
}
