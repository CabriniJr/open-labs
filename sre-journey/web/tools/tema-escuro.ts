// Gera, no build, as versões escura e OLED das folhas de estilo dos apps.
//
// O jogo tem perto de duas mil linhas de CSS com cores escritas à mão (a
// janela clássica, o caderno do Livro, os cartões dos Níveis...). Em vez de
// reescrever cada uma, este plugin do PostCSS lê cada regra com cor e acrescenta
// logo depois a mesma regra sob html[data-tema="escuro"] e html[data-tema="oled"],
// com a luminosidade invertida e o tom mantido (em OKLCH): fundo branco vira
// grafite (ou preto puro, no OLED), texto preto vira claro, o azul de link
// continua azul, só que claro o bastante para ler no escuro.
//
// Fica de fora o que já nasceu escuro (viewport, terminais, a tela retrô):
// inverter ali deixaria claro. E sombras continuam sombras. Os acertos finos
// da moldura (janela, barra de tarefas, menu) estão escritos à mão em
// src/tema.css, que carrega depois e manda.

type Rgba = [number, number, number, number];

// ---------- cor: hex/rgb ⇄ OKLCH ----------
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function paraOklch([r, g, b]: Rgba): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255].map(lin);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), Math.atan2(bb, a)];
}

export function deOklch(L: number, C: number, h: number): [number, number, number] {
  // reduz o croma até caber no sRGB (sem estourar canal)
  for (let c = C; ; c *= 0.92) {
    const a = c * Math.cos(h), b = c * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (rgb.every((v) => v >= -0.001 && v <= 1.001) || c < 0.002) return rgb.map((v) => Math.round(Math.min(1, Math.max(0, gam(Math.max(0, v)))) * 255)) as [number, number, number];
  }
}

const NOMES: Record<string, Rgba> = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };

export function lerCor(s: string): Rgba | null {
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  return NOMES[s.toLowerCase()] ?? null;
}

const hex = (n: number) => n.toString(16).padStart(2, '0');
function escrever([r, g, b, a]: Rgba): string {
  return a >= 1 ? `#${hex(r)}${hex(g)}${hex(b)}` : `#${hex(r)}${hex(g)}${hex(b)}${hex(Math.round(a * 255))}`;
}

export type TemaEscuro = 'escuro' | 'oled';
// a luminosidade invertida cai nesta faixa: o branco vira o fundo, o preto vira o texto
const FAIXA: Record<TemaEscuro, [number, number]> = { escuro: [0.25, 0.94], oled: [0, 0.94] };

/** A cor no tema escuro: luminosidade invertida, mesmo tom.
 *  Regra monotônica: no escuro um fundo nunca clareia (o que já era escuro
 *  fica como está: o marrom do Livro trancado, o azul do índice) e um texto
 *  nunca escurece (o branco sobre o azul continua branco). */
export function inverter(c: Rgba, tema: TemaEscuro, frente = false): Rgba {
  const [L, C, h] = paraOklch(c);
  const [fundo, texto] = FAIXA[tema];
  let L2 = fundo + (1 - L) * (texto - fundo);
  if (frente) {
    // texto de cor viva (link, alerta) precisa ficar legível no escuro
    if (C > 0.06) L2 = Math.max(L2, 0.68);
    if (L2 <= L) return c;
  } else {
    if (L2 >= L) return c;
    // no OLED, quase preto vira preto (o pixel apaga)
    if (tema === 'oled' && L2 < 0.12) L2 = 0;
  }
  const [r, g, b] = deOklch(L2, L2 === 0 ? 0 : C * (L2 < 0.35 ? 0.6 : 1), h);
  return [r, g, b, c[3]];
}

const COR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;
const PROPS = /^(color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|fill|stroke|caret-color|text-decoration-color|column-rule-color|accent-color)$/;
const SOMBRAS = /^(box-shadow|text-shadow)$/;
const FRENTE = /^(color|fill|stroke|caret-color|text-decoration-color|accent-color)$/;

/** O valor da declaração no tema, ou null se não há o que trocar. */
export function trocarValor(prop: string, valor: string, tema: TemaEscuro): string | null {
  const sombra = SOMBRAS.test(prop);
  if (!sombra && !PROPS.test(prop)) return null;
  if (/url\(/.test(valor) && !/gradient/.test(valor)) return null;
  let mudou = false;
  const novo = valor.replace(COR, (s) => {
    const c = lerCor(s);
    if (!c) return s;
    // sombra escura continua sombra; só o brilho (realce claro) escurece
    if (sombra && paraOklch(c)[0] < 0.6) return s;
    const n = inverter(c, tema, FRENTE.test(prop));
    if (n === c) return s;
    mudou = true;
    return escrever(n);
  });
  return mudou ? novo : null;
}

// o que já é escuro por desenho, ou é arte (céu do palco do Marcão, medalhas)
const ARQUIVOS_FORA = /(dimensoes|hud|boot|celular|demo|xterm|desktop\.css|xp\.css|tema\.css)/;
// na tela retrô, o monitor de plástico e o fósforo verde são o objeto: ficam;
// o papel de anotações ao lado escurece
const SELETORES_FORA = /\.(retro\b|rt-(mesa|monitor|tela|vidro|boot|cursor|scan|brilho|queixo|marca|led|botoes)|carteira|pl-bandeja|bd-tray|scene3d|scene-host|l3d|labels3d|ws-loading|gutter|lv-hero|lv-logo|cq-stage|cq-medal|cq-item-icon|ip\b|xpbtn|bd-cam|emp-cena|cena)/;

type No = { type: string; parent?: No; selector?: string; name?: string; nodes?: No[]; prop?: string; value?: string; source?: { input?: { file?: string } };
  clone(o?: object): No; cloneAfter(o?: object): No; append(n: No): void; after(n: No): void; remove(): void; each(f: (n: No) => void): void };

function prefixar(sel: string, tema: TemaEscuro): string {
  const raiz = `html[data-tema="${tema}"]`;
  return sel.split(/,(?![^(]*\))/).map((s) => {
    s = s.trim();
    if (s.startsWith(':root')) return raiz + s.slice(5);
    if (/^html\b/.test(s)) return raiz + s.slice(4);
    return `${raiz} ${s}`;
  }).join(', ');
}

/** O plugin do PostCSS (vite.config.ts → css.postcss.plugins). */
export function temaEscuro() {
  return {
    postcssPlugin: 'sj-tema-escuro',
    Once(raiz: No) {
      const arquivo = raiz.source?.input?.file ?? '';
      if (ARQUIVOS_FORA.test(arquivo) || /node_modules/.test(arquivo)) return;
      const regras: No[] = [];
      raiz.each(function andar(n: No) {
        if (n.type === 'rule') regras.push(n);
        else if (n.type === 'atrule' && n.name !== 'keyframes' && n.nodes) n.each(andar);
      });
      for (const r of regras) {
        if (!r.selector || SELETORES_FORA.test(r.selector)) continue;
        let depois = r;
        for (const tema of ['escuro', 'oled'] as TemaEscuro[]) {
          const nova = r.clone({ selector: prefixar(r.selector, tema), nodes: [] });
          r.each((d) => {
            if (d.type !== 'decl' || !d.prop || d.value === undefined) return;
            const v = trocarValor(d.prop, d.value, tema);
            if (v !== null) nova.append(d.clone({ value: v }));
          });
          if (nova.nodes?.length) { depois.after(nova); depois = nova; }
        }
      }
    },
  };
}
temaEscuro.postcss = true;
