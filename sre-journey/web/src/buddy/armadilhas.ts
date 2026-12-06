// As armadilhas: os erros previsíveis de cada conceito, com a dica certa na
// hora do erro. Cada fase traz as dela (mentor.armadilhas no YAML) e estas
// valem para todas. A dica aponta o caminho; a resposta inteira, não.
import type { Armadilha } from '../world';

export const GENERICAS: Armadilha[] = [
  { saida: 'command not found', fala: ['O shell não achou esse comando. Confere a digitação, letra por letra.', 'Se o comando existe em outra máquina, olha o prompt: você está na certa?'] },
  { saida: 'No such file or directory', fala: ['Esse caminho não existe a partir de onde você está.', '`pwd` diz onde você está, `ls` diz o que tem aqui. Caminho que começa com `/` vale de qualquer lugar.'] },
  { saida: '[Pp]ermission denied', fala: ['Permissão negada: o sistema não deixou. Às vezes é arquivo sem permissão de execução, às vezes é porta baixa sem root.'] },
  { saida: '[Aa]ddress already in use', fala: ['Já tem alguém ouvindo nessa porta. Duas pessoas não atendem o mesmo telefone.', '`ss -ltnp` mostra quem é. Mata o antigo com `kill` ou escolhe outra porta.'] },
  { saida: 'current-context is not set|The connection to the server localhost:8080 was refused', fala: ['O kubectl não sabe com qual cluster falar: nenhum contexto escolhido.', '`kubectl config get-contexts` lista; `use-context` escolhe.'] },
];

export type Gatilho = { tipo: 'cmd' | 'saida'; texto: string };

/** A primeira armadilha que bate com o comando ou a saída (as da fase antes das genéricas). */
export function armadilhaPara(g: Gatilho, daFase: Armadilha[] = []): Armadilha | null {
  for (const a of [...daFase, ...GENERICAS]) {
    const re = g.tipo === 'cmd' ? a.cmd : a.saida;
    if (!re) continue;
    try { if (new RegExp(re).test(g.texto)) return a; } catch { /* regex da fase inválida: ignora */ }
  }
  return null;
}

/** Tira as cores e os controles do terminal: sobra o texto que você leu. */
export function textoDoTerminal(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*\x07/g, '').replace(/\r/g, '');
}
