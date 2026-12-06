// O Marcão no tycoon: ele não some quando a fase acaba. Prod pegando fogo,
// avaliação, salário, contas, o dia acabando, comando caro: ele comenta,
// explica e aponta o caminho. Se você mandou ele ficar quieto, nas coisas
// sérias ele volta sozinho ("eu sei que você me escondeu, mas prod caiu").
import { useEffect, useRef } from 'react';
import { world } from '../world';
import { buddy, type Line } from './store';
import { licaoDoSintoma } from './licoes';

export { licaoDoSintoma };

/** pede para o desktop abrir um app (o cérebro não tem o shell na mão) */
export const abrirApp = (app: string) => window.dispatchEvent(new CustomEvent('sj-abrir', { detail: app }));

/** sério o bastante para ele voltar mesmo escondido */
const SERIO = /^(ALERTA|Cliente reclamou|Demitido|Você foi demitido|BAD|Avaliação do ciclo|Acabou a moleza)/;

function chama(lines: Line[], serio: boolean) {
  if (buddy.s.away) return;
  if (buddy.s.hidden) {
    if (!serio) return;
    buddy.show();
    lines = [{ text: 'Eu sei que você me escondeu. Mas isso aqui é sério.', mood: 'annoyed' }, ...lines];
  }
  buddy.say(lines, { interrupt: serio });
}

/** promoção abre projeto novo: o Marcão apresenta o case (uma vez por projeto) */
function anunciarProjetos() {
  setTimeout(() => {
    fetch('/api/projetos').then((r) => r.json()).then((ps: { id: string; titulo: string; case: string; nivel: string; aberto: boolean; nivelIdx: number }[]) => {
      const vistos: string[] = JSON.parse(localStorage.getItem('sj-projetos-vistos') ?? '[]');
      const novos = ps.filter((p) => p.aberto && p.nivelIdx > 1 && !vistos.includes(p.id));
      if (!novos.length) return;
      localStorage.setItem('sj-projetos-vistos', JSON.stringify([...vistos, ...novos.map((p) => p.id)]));
      const p = novos[0];
      chama([
        { text: `Cargo novo, projeto novo: **${p.titulo}**. ${p.case.split(/(?<=[.!?])\s/)[0]}`, mood: 'point' },
        { text: 'Mesmo esquema de sempre: chega o pedido, a gente faz o PDI antes, e você aprende fazendo num case de verdade.', mood: 'smug', actions: [{ label: 'Ver o projeto', primary: true, run: () => abrirApp('niveis') }] },
      ], false);
    }).catch(() => {});
  }, 9000);
}

export function useBuddyTycoon() {
  const visto = useRef(new Set<string>());
  const restava = useRef(8);
  const once = (k: string) => (visto.current.has(k) ? false : (visto.current.add(k), true));

  useEffect(() => world.onEvent((e) => {
    if (e.kind === 'certificado') {
      const t = (e.text ?? '').replace(/^Certificado:\s*/, '');
      setTimeout(() => chama([
        { text: `🎓 **${t}**. Passou na prova sem dica e no tempo. Isso ninguém te tira, nem se você recomeçar a carreira.`, mood: 'celebrate' },
        { text: 'Aura é isso: não é o crachá, é saber abrir o processo por dentro quando todo mundo quer reiniciar.', mood: 'thumbs', actions: [{ label: 'Ver o diploma', primary: true, run: () => abrirApp('certificacoes') }] },
      ], true), 1200);
      return;
    }
    if (e.kind === 'kit') {
      const peca = (e.text ?? '').replace(/^Novo no kit:\s*/, '').replace(/\s*\(.*$/, '');
      setTimeout(() => chama([
        { text: `🧰 **${peca}** foi pro seu kit. Do jeito que você deixou, com os seus erros e acertos.`, mood: 'smug' },
        { text: 'Quando a cooperativa (ou a próxima empresa) precisar disso de novo, sobe o seu. Você não refaz: você reusa. É assim que se constrói coisa grande.', mood: 'point', actions: [{ label: 'Abrir o kit', primary: true, run: () => abrirApp('kit') }] },
      ], false), 6500);
      return;
    }
    if (e.kind === 'grana') {
      const t = e.text ?? '';
      const serio = SERIO.test(t);
      if (/^ALERTA/.test(t)) {
        chama([
          { text: `🚨 **Alerta!** ${t.replace(/^ALERTA\s*/, '')}`, mood: 'shock' },
          { text: 'Foi o alerta que te avisou, não o cliente. É pra isso que serve a observabilidade. Bora olhar o sintoma.', mood: 'point', actions: [{ label: 'Abrir a Nuvenzinha', primary: true, run: () => abrirApp('nuvem') }] },
        ], true);
      } else if (/^Cliente reclamou/.test(t)) {
        chama([
          { text: 'Ficou sabendo pelo **Twitter**. Horas depois de começar. O MTTR já começa estourado.', mood: 'facepalm' },
          { text: 'Com observabilidade ligada o alerta chegava na hora. Anota isso pra avaliação.', mood: 'point', actions: [{ label: 'Abrir a Nuvenzinha', primary: true, run: () => abrirApp('nuvem') }] },
        ], true);
      } else if (/^Ação errada/.test(t)) {
        const l = licaoDoSintoma(t);
        chama([{ text: 'Não era isso. Uma hora a mais no MTTR. Olha o **sintoma** de novo:', mood: 'facepalm' }, ...(l ?? [])], false);
      } else if (/resolvido por você/.test(t)) {
        chama([{ text: `${t}. Prod de pé. Depois escreve o postmortem: o que aconteceu, por que, e o que impede de novo.`, mood: 'celebrate' }], false);
      } else if (/resolvido por bot/.test(t) && once('bot')) {
        chama([{ text: 'O bot plantonista resolveu sozinho. É isso que é gerir: o time resolve, você remove obstáculo.', mood: 'smug' }], false);
      } else if (/^Avaliação do ciclo/.test(t)) {
        const nota = Number(/nota (\d+)/.exec(t)?.[1] ?? 0);
        chama([
          nota >= 80 ? { text: `Avaliação: **${nota}**. Destaque. Falei bem de você no comitê (não se acostuma).`, mood: 'celebrate' }
            : nota >= 50 ? { text: `Avaliação: **${nota}**. Ok. Dá pra mais: SLO, prazo e MTTR, é isso que eu olho.`, mood: 'think' }
              : { text: `Avaliação: **${nota}**. Isso é advertência. Prod com SLO furado e entrega atrasada não dá pra defender.`, mood: 'angry' },
        ], true);
      } else if (/^O Marcão defendeu/.test(t)) {
        chama([{ text: 'Defendi no comitê e passou. Parabéns, de verdade. Agora a régua sobe junto.', mood: 'celebrate' }], false);
        anunciarProjetos();
      } else if (/te contratou/.test(t)) {
        if (/pediu as contas/.test(t)) chama([{ text: 'Vai mesmo, né? Tá certo, salário é salário. Me manda o LinkedIn novo. (Eu vou junto, o jogo precisa de mim.)', mood: 'celebrate' }], true);
        else if (once('contratado')) chama([
          { text: 'Contratado! Crachá, salário, avaliação a cada 30 dias. Eu sou seu gerente, prazer. Acabou o tutorial.', mood: 'celebrate' },
          { text: 'Daqui pra frente o trabalho chega como **desafio**: alguém pede (eu, o cliente, o financeiro), você aceita, resolve, e isso vira dinheiro, prod e **aura**.', mood: 'point' },
          { text: 'E a Faculdade acabou: agora é **PDI**, 1:1 comigo. Mesmo esquema: antes de cada desafio eu te ensino o conceito novo, página por página, você anota no caderno e me vê fazendo na prática.' , mood: 'point' },
          { text: 'O primeiro pedido já está na fila: tem incidente no checkout. Aceita que a gente marca o PDI.', mood: 'smug', actions: [{ label: 'Ver os desafios', primary: true, run: () => abrirApp('niveis') }] },
        ], true);
        else { chama([{ text: 'Contratado! Crachá novo, régua nova. Eu continuo de olho.', mood: 'celebrate' }], true); anunciarProjetos(); }
      } else if (/open to work/.test(t)) {
        chama([{ text: 'Vi seu "open to work". Não é pessoal, mas reprovou lá e ficou sem os dois. Freela até a próxima.', mood: 'annoyed' }], true);
      } else if (/demitido/i.test(t)) {
        chama([{ text: 'Isso doeu em mim também. Freela paga as contas enquanto você procura outro. E o que você aprendeu ninguém tira.', mood: 'tired' }], true);
      } else if (/^Acabou a moleza/.test(t)) {
        chama([
          { text: 'Saiu de casa, hein? Agora tem **aluguel, internet e celular** todo dia 30.', mood: 'smug' },
          { text: 'Freela, emprego, prod dando lucro: escolhe. Olha o saldo no Banco Bão.', mood: 'point', actions: [{ label: 'Abrir o Banco Bão', primary: true, run: () => abrirApp('grana') }] },
        ], true);
      } else if (/^Caiu o salário/.test(t) && once('salario')) {
        chama([{ text: 'Caiu o salário! Antes de gastar: o aluguel vence junto.', mood: 'celebrate' }], false);
      } else if (/O banco ligou/.test(t) && once('banco')) {
        chama([{ text: 'O gerente do banco me ligou procurando você. Cheque especial é o boss final. Corta máquina parada.', mood: 'shock' }], true);
      } else if (/tomou de volta uma xepa/.test(t) && once('xepa')) {
        chama([{ text: 'Spot é assim: barato porque some. Bom pra réplica a mais, ruim pra única.', mood: 'point' }], false);
      } else if (/influencer|Black Friday|newsletter/.test(t) && once('evento')) {
        chama([{ text: 'Pico vindo! Aguenta? Olha a capacidade contra a demanda antes que vire pedido perdido.', mood: 'shock', actions: [{ label: 'Abrir a Nuvenzinha', primary: true, run: () => abrirApp('nuvem') }] }], false);
      } else if (serio) {
        chama([{ text: t, mood: 'shock' }], true);
      }
    } else if (e.kind === 'tempo') {
      // "build de imagem · 1h (restam 5h30 hoje)"
      const t = e.text ?? '';
      const resta = (() => {
        const m = /restam (?:(\d+)h)?(\d+)?(?: min)?/.exec(t);
        if (!m) return 8;
        return Number(m[1] ?? 0) + Number(m[2] ?? 0) / 60;
      })();
      if (resta > restava.current + 1 && once('virou-dia')) {
        chama([{ text: 'Virou o dia. Cada comando gasta hora de trabalho: olhar é barato, build e apply custam uma hora. Escolhe bem.', mood: 'point' }], false);
      } else if (resta < 2 && restava.current >= 2) {
        chama([{ text: `Restam ${resta < 1 ? 'menos de uma hora' : 'menos de duas horas'} hoje. O prazo não espera.`, mood: 'think' }], false);
      }
      restava.current = resta;
      if (/^build de imagem/.test(t) && once('build')) {
        chama([{ text: 'Build custou uma hora. Testa local antes de subir, mas não fica rebuildando à toa: CI faria isso por você.', mood: 'point' }], false);
      } else if (/^mudança no cluster/.test(t) && once('apply')) {
        chama([{ text: '`kubectl apply`: uma hora entre aplicar, esperar o rollout e conferir. Lê o YAML antes, sai mais barato.', mood: 'point' }], false);
      } else if (/^rollback/.test(t) && once('rollback')) {
        chama([{ text: 'Rollback: a ação mais barata de um incidente. Volta primeiro, investiga depois.', mood: 'smug' }], false);
      }
    }
  }), []);
}
