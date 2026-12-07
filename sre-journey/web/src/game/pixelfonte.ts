// Uma fonte de pixel 3×5 (arte original): letra nítida em qualquer escala,
// para o que é desenhado em canvas pequeno e ampliado sem suavizar (o
// certificado, os quadros do seu canto). Só maiúsculas, números e o básico;
// acento sai sem acento.
// cada letra: as 5 linhas de 3 pixels, de cima para baixo (# aceso)
const GL: Record<string, string> = {
  'A': '.#.#.#####.##.#',
  'B': '##.#.###.#.###.',
  'C': '.###..#..#...##',
  'D': '##.#.##.##.###.',
  'E': '####..##.#..###',
  'F': '####..##.#..#..',
  'G': '.###..#.##.#.##',
  'H': '#.##.#####.##.#',
  'I': '###.#..#..#.###',
  'J': '..#..#..##.#.#.',
  'K': '#.##.###.#.##.#',
  'L': '#..#..#..#..###',
  'M': '#.########.##.#',
  'N': '##.#.##.##.##.#',
  'O': '.#.#.##.##.#.#.',
  'P': '##.#.###.#..#..',
  'Q': '.#.#.##.###..##',
  'R': '##.#.###.#.##.#',
  'S': '.###...#...###.',
  'T': '###.#..#..#..#.',
  'U': '#.##.##.##.####',
  'V': '#.##.##.##.#.#.',
  'W': '#.##.########.#',
  'X': '#.##.#.#.#.##.#',
  'Y': '#.##.#.#..#..#.',
  'Z': '###..#.#.#..###',
  '0': '####.##.##.####',
  '1': '.#.##..#..#.###',
  '2': '##...#.#.#..###',
  '3': '##...#.#...###.',
  '4': '#.##.####..#..#',
  '5': '####..##...###.',
  '6': '.###..####.####',
  '7': '###..#.#..#..#.',
  '8': '####.#####.####',
  '9': '####.####..###.',
  '-': '......###......',
  '.': '.............#.',
  ':': '....#.....#....',
  '/': '..#..#.#.#..#..',
  '!': '.#..#..#.....#.',
  '?': '##...#.#.....#.',
  '·': '.......#.......',
  ' ': '...............',
  '+': '....#.###.#....',
  '>': '#...#...#.#.#..',
  '_': '............###',
  '*': '.#.###.#.#.#...',
};

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** largura em pixels de um texto (3 por letra + 1 de espaço) */
export const larguraTexto = (s: string, esc = 1) => Math.max(0, semAcento(s).length * 4 - 1) * esc;

/** escreve em pixels: (x, y) é o canto de cima à esquerda */
export function escrever(c: CanvasRenderingContext2D, s: string, x: number, y: number, cor: string, esc = 1) {
  c.fillStyle = cor;
  let cx = x;
  for (const ch of semAcento(s)) {
    const g = GL[ch] ?? GL['?'];
    for (let i = 0; i < 15; i++) if (g[i] === '#') c.fillRect(cx + (i % 3) * esc, y + Math.floor(i / 3) * esc, esc, esc);
    cx += 4 * esc;
  }
}

/** quebra em linhas que cabem em `w` pixels */
export function quebrar(s: string, w: number): string[] {
  const max = Math.max(1, Math.floor((w + 1) / 4));
  const linhas: string[] = [];
  let l = '';
  for (const p of s.split(/\s+/)) {
    if (!l) l = p;
    else if ((l + ' ' + p).length <= max) l += ' ' + p;
    else { linhas.push(l); l = p; }
  }
  if (l) linhas.push(l);
  return linhas.map((x) => (x.length > max ? x.slice(0, max - 1) + '.' : x));
}
