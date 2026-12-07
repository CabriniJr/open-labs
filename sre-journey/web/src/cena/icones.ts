// ICONES_SRE: o que cada peça é, num relance. Traço 24×24, como os catálogos
// dos handbooks do OpenLabs. Um papel tem o mesmo ícone em todas as lentes.
export const ICONES_SRE = {
  host: 'M4 4h16v6H4z M4 14h16v6H4z M7 7h1 M7 17h1 M12 7h5 M12 17h5',
  bridge: 'M2 10h20v5H2z M5 12.5h1 M8 12.5h1 M11 12.5h1 M14 12.5h1 M17 12.5h2 M6 10V6 M12 10V6 M18 10V6',
  gateway: 'M3 4h18v12H3z M8 20h8 M12 16v4 M7 9l3 3-3 3',
  porta: 'M8 3v5 M16 3v5 M5 8h14v3a7 7 0 0 1-14 0z M12 18v3',
  pod: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  controle: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M12 3v5 M12 16v5 M3 12h5 M16 12h5',
  motor: 'M2 14h20v5H2z M5 14v-3h3v3 M9 14v-3h3v3 M13 14v-3h3v3 M9 11V8h3v3 M18 16.5h1',
  processo: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
} as const;
export type Icone = keyof typeof ICONES_SRE;

export function icone(k: Icone, cls = 'ic') {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES_SRE[k]}"/></svg>`;
}
