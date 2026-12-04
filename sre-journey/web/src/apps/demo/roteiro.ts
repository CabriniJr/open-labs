// O roteiro da demonstração do Marcão: tirado da própria página do capítulo,
// do mesmo jeito que os nossos testes jogam a fase. Cada snippet vira um passo
// (ele fala, digita, a saída aparece) e o viewport reage ao que o comando faz.
//
// Puro (testado em roteiro.test.ts): a tela só encena o que sai daqui.
import type { Pagina } from '../../world';

/** O que aparece no mini viewport depois de um comando. */
export type Efeito =
  | { tipo: 'cartoes'; tipoObj: string; itens: { nome: string; estado: string }[] }  // tabela do kubectl / ps
  | { tipo: 'porta'; no: string; porta: number }                                       // algo passou a ouvir
  | { tipo: 'pacote'; de: string; para: string; ok: boolean }                          // uma requisição
  | { tipo: 'arquivo'; no: string; nome: string }                                      // escreveu/criou arquivo
  | { tipo: 'nada' };

export type Passo = { fala: string; cmd?: string; saida?: string; no?: string; efeito: Efeito };

const tiraMarcas = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');

/** Lê a saída como tabela (NAME READY STATUS…): uma linha, um objeto. */
export function linhasDaTabela(saida: string): { nome: string; estado: string }[] {
  const ls = saida.split('\n').map((l) => l.trimEnd()).filter(Boolean);
  if (ls.length < 2) return [];
  const cab = ls[0].trim().split(/\s+/);
  if (!/^(NAME|PID|USER|NAMESPACE)$/i.test(cab[0])) return [];
  const achar = (r: RegExp) => cab.findIndex((c) => r.test(c));
  const iEstado = achar(/^(STATUS|STAT)$/i) >= 0 ? achar(/^(STATUS|STAT)$/i) : achar(/^(READY|TYPE)$/i);
  return ls.slice(1).map((l) => {
    const col = l.trim().split(/\s+/);
    const nome = /^PID$/i.test(cab[0]) ? col.at(-1) ?? col[0] : /^USER$/i.test(cab[0]) ? col.at(-1) ?? col[0] : col[0];
    return { nome: (nome ?? '').slice(0, 40), estado: iEstado >= 0 ? col[iEstado] ?? '' : '' };
  }).filter((x) => x.nome);
}

const TIPO_K8S: [RegExp, string][] = [[/\b(pods?|po)\b/, 'Pod'], [/\b(deploy|deployments?)\b/, 'Deployment'], [/\b(svc|services?)\b/, 'Service'], [/\b(nodes?|no)\b/, 'Node'], [/\b(ns|namespaces?)\b/, 'Namespace'], [/\b(rs|replicasets?)\b/, 'ReplicaSet']];

/** O que um comando faz, do ponto de vista do desenho. */
export function efeitoDe(cmd: string, saida = '', no = 'node-1'): Efeito {
  const c = cmd.trim();
  const tabela = linhasDaTabela(saida);
  if (/^kubectl\s+get\b/.test(c) && tabela.length) {
    const t = TIPO_K8S.find(([r]) => r.test(c.replace(/^kubectl\s+get\s+/, '').split(/\s/)[0]))?.[1] ?? 'Objeto';
    return { tipo: 'cartoes', tipoObj: t, itens: tabela.slice(0, 8) };
  }
  if (/^ps\b/.test(c) && tabela.length) return { tipo: 'cartoes', tipoObj: 'Processo', itens: tabela.slice(0, 8).map((x) => ({ ...x, estado: x.estado || 'rodando' })) };
  // um servidor que ficou de pé: a porta vem do comando ou do log dele ("subindo na :8080")
  if (/(http\.server|serve|nc\s+-l|go run|python3?\s+\S+\.py)/.test(c) && !/error|imported and not used|cannot|undefined/i.test(saida)) {
    const porta = /http\.server\s+(\d{2,5})/.exec(c)?.[1] ?? /(?:--port[ =]|-l\s+(?:-p\s+)?)(\d{2,5})/.exec(c)?.[1] ?? /(?:listen|subindo|ouvindo|serving)[^\n]*?:(\d{2,5})\b/i.exec(saida)?.[1] ?? /\bport\s+(\d{2,5})/i.exec(saida)?.[1];
    if (porta) return { tipo: 'porta', no, porta: Number(porta) };
  }
  const curl = /^curl\b.*?(?:https?:\/\/)?([\w.-]+):(\d+)/.exec(c);
  if (curl) {
    const alvo = /^(localhost|127\.0\.0\.1)$/.test(curl[1]) ? no : curl[1];
    return { tipo: 'pacote', de: no, para: alvo, ok: !/refused|Failed|timed out|Could not/i.test(saida) };
  }
  const arq = /(?:>\s*|touch\s+|mkdir\s+(?:-p\s+)?)([\w./-]+)\s*$/.exec(c);
  if (arq) return { tipo: 'arquivo', no, nome: arq[1].split('/').pop()! };
  return { tipo: 'nada' };
}

/** A demonstração de uma página: abertura, um passo por snippet, fecho. */
export function roteiroDa(p: Pagina): Passo[] {
  const passos: Passo[] = [];
  const abre = p.marcao ? tiraMarcas(p.marcao) : p.anotar?.[0] ? `${p.titulo}. O que importa aqui: ${tiraMarcas(p.anotar[0])}.` : `${p.titulo}. Olha só como é na prática.`;
  passos.push({ fala: `Compartilhei a tela. ${abre}`, efeito: { tipo: 'nada' } });
  for (const s of p.snippets ?? []) {
    const no = s.no ?? 'node-1';
    const fala = s.nota ? tiraMarcas(s.nota) : `Agora: ${tiraMarcas(s.cmd)}.`;
    passos.push({ fala: fala.charAt(0).toUpperCase() + fala.slice(1), cmd: s.cmd, saida: s.saida, no, efeito: efeitoDe(s.cmd, s.saida, no) });
  }
  passos.push({ fala: 'É isso. Sua vez: anota o que você viu, com as suas palavras. No desafio quem digita é você.', efeito: { tipo: 'nada' } });
  return passos;
}

/** As máquinas que aparecem no mini viewport: as dos snippets, na ordem. */
export function maquinasDo(passos: Passo[]): string[] {
  const out: string[] = [];
  for (const p of passos) {
    for (const n of [p.no, p.efeito.tipo === 'pacote' ? p.efeito.para : undefined]) if (n && !out.includes(n) && !/^\d|\./.test(n)) out.push(n);
  }
  return out.length ? out.slice(0, 3) : ['node-1'];
}
