// O humor do Marcão. "zoeiro" é ironia de sênior cansado, com palavrão; zoa o
// que você FEZ, nunca quem você é. "familia" é a mesma piada sem palavrão.
// Cada chave tem as duas listas; ele sorteia uma fala.
import type { Humor, Mood } from './store';

type Pool = { mood?: Mood; zoeiro: string[]; familia: string[] };

export const ZOEIRA: Record<string, Pool> = {
  sudo: { mood: 'facepalm',
    zoeiro: ['`sudo`? Você é **root**, porra. Tá pedindo permissão pra quem, pro papa?', 'Root rodando sudo. É tipo pedir licença pra entrar na própria casa pelado.'],
    familia: ['`sudo`? Você já é **root**. Tá pedindo permissão pra quem?', 'Root rodando sudo. É pedir licença pra entrar na própria casa.'] },
  typo: { mood: 'roll',
    zoeiro: ['Digitou com o cotovelo? Eu espero.', 'Esse comando aí não existe nem no seu coração. Tenta de novo, com os dedos dessa vez.', 'Typo em comando de três letras. O teclado tá bêbado ou é você?'],
    familia: ['Digitou com o cotovelo? Eu espero.', 'Esse comando não existe. Tenta de novo, com calma.'] },
  vim: { mood: 'smug',
    zoeiro: ['Entrou no vim. Foi bom te conhecer. (`Esc` e depois `:q!` — de nada, filho.)', 'Vim aberto. Agora é você, ele e o resto da sua vida. `:q!` sai.'],
    familia: ['Entrou no vim. Boa sorte. (`Esc` e depois `:q!` sai.)'] },
  rmrf: { mood: 'shock',
    zoeiro: ['`rm -rf /`?! Puta merda. Sorte sua que é container, senão eu já tava atualizando o currículo por você.', 'Apagou o mundo. Corajoso. Burro, mas corajoso.'],
    familia: ['`rm -rf /`?! Ainda bem que é container. Na vida real isso é demissão.'] },
  exit: { mood: 'roll',
    zoeiro: ['Deu `exit`. O terminal volta, a vergonha fica.', 'Saiu do shell. Fugir não resolve, mas eu respeito.'],
    familia: ['Deu `exit`. O terminal volta, relaxa.'] },
  clear: { mood: 'smug',
    zoeiro: ['Terceiro `clear`. Limpar a tela não limpa a cagada, tá?', 'Se esconder a saída resolvesse incidente, eu tava aposentado.'],
    familia: ['Terceiro `clear`. Limpar a tela não resolve o problema, tá?'] },
  ls: { mood: 'roll',
    zoeiro: ['Quinto `ls`. Os arquivos não vão brotar só porque você olhou de novo, caralho.', 'Mais um `ls`. Quer que eu imprima e plastifique?'],
    familia: ['Quinto `ls`. Os arquivos não mudam se você olhar de novo.'] },
  chmod777: { mood: 'facepalm',
    zoeiro: ['`chmod 777`. Vou fingir que não vi. O time de segurança não vai fingir.', '777: a solução de quem desistiu de entender permissão. Tô decepcionado e não tô surpreso.'],
    familia: ['`chmod 777`. Vou fingir que não vi. O time de segurança não vai.'] },
  kill9: { mood: 'smug',
    zoeiro: ['`kill -9`. A marretada. O processo nem pôde se despedir da família.', '-9 direto, sem nem tentar um SIGTERM. Frio. Gostei.'],
    familia: ['`kill -9`. A marretada. Nem um SIGTERM antes?'] },
  man: { mood: 'shock',
    zoeiro: ['Abriu o **man**?! Quem é você e o que fez com o júnior?', 'Lendo documentação. Vou chorar. Não conta pra ninguém.'],
    familia: ['Abriu o **man**?! Orgulho.'] },
  ping: { mood: 'smug',
    zoeiro: ['`ping`. O "tem alguém aí?" dos desesperados. Funciona, pelo menos.'],
    familia: ['`ping`. O clássico "tem alguém aí?". Funciona.'] },
  porta8000: { mood: 'facepalm',
    zoeiro: ['Subiu na **8000**, o padrão. O briefing falou 8080. Ler é fundamental, meu anjo.'],
    familia: ['Subiu na **8000**, o padrão. A fase pede 8080. Ler é fundamental.'] },
  recusadaDeNovo: { mood: 'roll',
    zoeiro: ['De novo nessa porta? Ninguém vai abrir, parceiro. Não é o crush.', 'Insistir na porta fechada não é resiliência, é teimosia.'],
    familia: ['De novo nessa porta? Ninguém vai abrir.', 'Insistir na porta fechada não é resiliência, é teimosia.'] },
  dica: { mood: 'smug',
    zoeiro: ['Pediu dica. Anotado no seu PDI.', 'Dica liberada. A estrela "sem dicas" foi pro saco.', 'Toma a dica. Mas que fique registrado em ata.'],
    familia: ['Pediu dica. Anotado no seu PDI.', 'Dica liberada. A estrela "sem dicas" já era.'] },
  tempoEstourou: { mood: 'roll',
    zoeiro: ['Estourou o tempo. A estrela do relógio foi embora, igual o SLA do mês passado.'],
    familia: ['Estourou o tempo. A estrela do relógio foi embora.'] },
  cutucar: { mood: 'facepalm',
    zoeiro: ['Para de me cutucar, porra. Eu tô trabalhando. Mais ou menos.', 'Clicar mil vezes não faz o deploy subir mais rápido.'],
    familia: ['Para de me cutucar. Eu tô trabalhando. Mais ou menos.'] },
  acordar: { mood: 'shock',
    zoeiro: ['Hã? Tô acordado! Tava só… compilando. Com os olhos fechados.'],
    familia: ['Hã? Tô acordado! Tava só… compilando.'] },
  fimTour: { mood: 'thumbs',
    zoeiro: ['Tour feito. Um passo de cada vez e, quando vê, você escreveu Go. Não conta pra ninguém que foi fácil.'],
    familia: ['Tour feito. Um passo de cada vez, e já foi.'] },
  fimAulaCert: { mood: 'thumbs',
    zoeiro: ['Aula feita. Agora fecha o caderno e confere se dá pra refazer de cabeça, porque na prova eu fico mudo.'],
    familia: ['Aula feita. Revisa o caderno: na prova não tem dica.'] },
  provaForaDoTempo: { mood: 'tired',
    zoeiro: ['Resolveu, mas passou do tempo. A banca não aceita. Respira, revisa o caderno e tenta de novo: dessa vez você já sabe o caminho.'],
    familia: ['Passou do tempo da prova. Revisa e tenta de novo.'] },
  fimAulaProd: { mood: 'thumbs',
    zoeiro: ['Aula feita, e o prod continua lá, rodando, do jeito que você deixou. Amanhã ele te chama de novo. Às 3 da manhã, se tiver sorte.'],
    familia: ['Aula feita. O prod continua lá do jeito que você deixou: na próxima ele te chama.'] },
  fimPar: { mood: 'dance',
    zoeiro: ['POC de pé. Viu? Instalar ferramenta de verdade é achar a imagem, fixar a versão e ler a doc. O resto é você brigando com YAML. Foi pro seu kit.'],
    familia: ['POC de pé. Achar a imagem, fixar a versão, ler a doc: é sempre isso. Foi pro seu kit.'] },
  fim1: { mood: 'shrug',
    zoeiro: ['Uma estrela. Passou raspando, igual estagiário no período de experiência.'],
    familia: ['Uma estrela. Passou raspando.'] },
  fim2: { mood: 'smug',
    zoeiro: ['Duas estrelas. Bom. Não ótimo. Bom. Eu também não sou ótimo, relaxa.'],
    familia: ['Duas estrelas. Bom, não ótimo. Dá pra buscar a terceira.'] },
  fim3: { mood: 'dance',
    zoeiro: ['Três estrelas. Tá, tá, você é bom. Não se acostuma que a próxima fase é mais filha da puta.'],
    familia: ['Três estrelas. Tá, você é bom. Não se acostuma.'] },
  travou: { mood: 'think',
    zoeiro: ['Travou, né? Tá na cara. Quer uma dica? Custa a estrela "sem dicas" e um pouco do seu orgulho.'],
    familia: ['Travou? Quer uma dica? Custa a estrela "sem dicas".'] },
  // ----- escalada da irritação -----
  irritado1: { mood: 'annoyed',
    zoeiro: ['Tô olhando o relógio, viu. Não é indireta. É direta mesmo.', 'Ô, sem pressa. Eu só tenho mais doze PRs pra revisar.'],
    familia: ['Tô olhando o relógio, viu. Não é indireta.', 'Sem pressa. Eu só tenho mais doze PRs pra revisar.'] },
  irritado2: { mood: 'angry',
    zoeiro: ['Tá de sacanagem, né? Respira, lê o objetivo de novo. Devagar. Com os olhos.', 'Minha veia da testa tá pulsando. Isso nunca é bom sinal pra você.'],
    familia: ['Tá de brincadeira, né? Respira e lê o objetivo de novo. Devagar.', 'Minha veia da testa tá pulsando. Isso não é bom sinal.'] },
  irritado3: { mood: 'furious',
    zoeiro: ['PUTA QUE PARIU. Eu vou abrir um incidente com o seu nome no título.', 'Eu juro que vou escrever um postmortem sobre você. Com linha do tempo.'],
    familia: ['AAAAH. Eu vou abrir um incidente com o seu nome no título.', 'Vou escrever um postmortem sobre você. Com linha do tempo.'] },
  rageQuit: { mood: 'furious',
    zoeiro: ['Chega. Vou tomar um café. Não mexe em nada. Mexe, na verdade, é o seu trabalho. Mas sem mim.'],
    familia: ['Chega. Vou tomar um café. Quando eu voltar quero ver progresso.'] },
  voltou: { mood: 'tired',
    zoeiro: ['Voltei. Café tomado, paciência recarregada em uns 40%. Não gasta tudo de uma vez.'],
    familia: ['Voltei. Café tomado, paciência recarregada. Uns 40%.'] },
  acalmou: { mood: 'smug',
    zoeiro: ['Ah, agora sim. Tá vendo como não doeu? Doeu em mim, mas tudo bem.', 'Viu? Era só ler. A veia já tá voltando pro lugar.'],
    familia: ['Agora sim. Tá vendo como não doeu?', 'Viu? Era só ler. Já tô mais calmo.'] },
  repetido: { mood: 'roll',
    zoeiro: ['Terceira vez o mesmo comando esperando resultado diferente. Tem um nome pra isso e não é "debugging".'],
    familia: ['Terceira vez o mesmo comando esperando resultado diferente. Isso não é debugging.'] },
  // ----- desconfiança -----
  colou: { mood: 'suspicious',
    zoeiro: ['Hmm. Três comandos no mesmo segundo? Colou isso de onde, do ChatGPT? Eu vi, tá?', 'Ctrl+V detectado. Copiar é fácil; quero ver explicar na entrevista.'],
    familia: ['Hmm. Três comandos no mesmo segundo? Colou de onde?', 'Ctrl+V detectado. Copiar é fácil; quero ver explicar depois.'] },
  suspeito: { mood: 'suspicious',
    zoeiro: ['Peraí. Rápido demais. Tá com a resposta aberta em outra aba, né? Deixa eu ver esse histórico…', 'Ninguém acerta assim de primeira. Ou você é muito bom ou tá roubando. Aposto na segunda.'],
    familia: ['Peraí. Rápido demais. Tá com a resposta aberta em outra aba?', 'Ninguém acerta assim de primeira. Ou você é muito bom ou tá colando.'] },
  suspeitoFim: { mood: 'suspicious',
    zoeiro: ['Zero erro, zero dica e em tempo recorde. Vou mandar seu histórico pra auditoria. É sério. Tô quase acreditando.'],
    familia: ['Zero erro, zero dica e em tempo recorde. Vou mandar pra auditoria. Tô quase acreditando.'] },
  inocente: { mood: 'smug',
    zoeiro: ['Tá, olhei o histórico. Você digitou mesmo. Retiro a acusação. Mas fico de olho.'],
    familia: ['Olhei o histórico. Você digitou mesmo. Retiro a acusação.'] },
  // ----- tédio e arrasto -----
  tedio: { mood: 'yawn',
    zoeiro: ['*boceja* Avisa quando for fazer alguma coisa.', 'Esse silêncio é você pensando ou o Wi-Fi caiu?'],
    familia: ['*boceja* Avisa quando for fazer alguma coisa.', 'Esse silêncio é você pensando?'] },
  arrastar: { mood: 'dangle',
    zoeiro: ['Ei! Me põe no chão, porra! Isso não tá no meu contrato!', 'Me larga! Eu tenho labirintite!'],
    familia: ['Ei! Me põe no chão! Isso não tá no contrato!', 'Me larga! Eu tenho labirintite!'] },
  chegou: { mood: 'wave',
    zoeiro: ['Chegou o container. Dentro dele, infelizmente pra você, eu.'],
    familia: ['Chegou o container. Dentro dele: eu.'] },
  conquista: { mood: 'celebrate',
    zoeiro: ['Conquista desbloqueada: **{nome}**. Vou pendurar na geladeira.', 'Olha só, **{nome}**. Põe no LinkedIn que eu dou like.'],
    familia: ['Conquista desbloqueada: **{nome}**.', 'Olha só, **{nome}**. Põe no LinkedIn.'] },
  roupa: { mood: 'wave',
    zoeiro: ['Que tal? Agora sim eu pareço alguém que ganha bem.'],
    familia: ['Que tal? Roupa nova, mesmo sênior.'] },
  achou: { mood: 'shock',
    zoeiro: ['Puta merda, você achou a {item}? Fuçou com `ls -a`, né. É assim que se acha merda escondida em produção também.',
      'Achou a {item}. Arquivo com ponto na frente não é segredo, é só preguiça de quem escondeu. Pega, é sua.'],
    familia: ['Olha só, achou a {item}! Arquivo com ponto na frente só some do `ls` comum. O `ls -a` mostra tudo.',
      'Achou a {item}. Curiosidade é metade do trabalho de plataforma. Pode levar.'] },
  vestiu: { mood: 'wave',
    zoeiro: ['Combinou? Não. Mas eu vou usar mesmo assim.', 'Estilo é o que separa o sênior do pleno. Isso e o salário.'],
    familia: ['Combinou? Talvez. Vou usar mesmo assim.', 'Visual novo, mesmo mau humor.'] },
  tonto: { mood: 'dizzy',
    zoeiro: ['Para... tudo girando... eu disse que tinha labirintite, porra.', 'Quantos de você tem aí? Eu tô vendo três. Os três digitando errado.'],
    familia: ['Para... tudo girando... eu avisei da labirintite.', 'Quantos de você tem aí? Tô vendo três.'] },
  carinho: { mood: 'blush',
    zoeiro: ['Ô... para com isso. Tem gente olhando. ...Pode continuar.', 'Carinho não fecha ticket, mas ajuda.'],
    familia: ['Ô... para com isso. Tem gente olhando. ...Pode continuar.', 'Carinho não fecha ticket, mas ajuda.'] },
  pousou: { mood: 'shock',
    zoeiro: ['Ai! Minha coluna. Vou abrir um incidente contra você.'],
    familia: ['Ai! Minha coluna. Vou abrir um incidente.'] },
  olhando: { mood: 'smug',
    zoeiro: ['Tá me encarando por quê? O terminal é lá embaixo.', 'Para de passar o mouse em mim, porra. Isso aqui não é botão.'],
    familia: ['Tá me olhando por quê? O terminal é lá embaixo.', 'Eu não sou um botão, viu? Mas pode clicar.'] },
};

// erros de digitação clássicos
const TYPO = /^(sl|gti|got|gi|cd\.\.|ls-la|claer|clera|cealr|exti|eixt|pyhton3?|pytohn3?|ptyhon3?|cta|tial|grpe|suod|sduo|mkae|whomai|hsotname|hostanme|ipa)(\s|$)/;

/** Qual piada um comando merece (ou nenhuma). */
export function roastFor(cmd: string, counts: Record<string, number>): string | null {
  const bump = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  if (/^sudo\b/.test(cmd)) return 'sudo';
  if (/\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+\/(\*|\s|$)/.test(cmd)) return 'rmrf';
  if (/^(vim?|vi)(\s|$)/.test(cmd)) return 'vim';
  if (/^man\s/.test(cmd)) return 'man';
  if (/chmod\s+(-R\s+)?777/.test(cmd)) return 'chmod777';
  if (/\bkill\s+-(9|KILL)\b/.test(cmd)) return 'kill9';
  if (/^python3?\s+-m\s+http\.server\s*$/.test(cmd)) return 'porta8000';
  if (TYPO.test(cmd)) return 'typo';
  if (/^exit$/.test(cmd)) return 'exit';
  if (/^ping\s/.test(cmd) && bump('ping') === 1) return 'ping';
  if (/^clear$/.test(cmd) && bump('clear') === 3) return 'clear';
  if (/^ls(\s|$)/.test(cmd) && bump('ls') === 5) return 'ls';
  return null;
}

export function joke(key: string, humor: Humor, vars: Record<string, string> = {}): { text: string; mood?: Mood } | null {
  const p = ZOEIRA[key];
  if (!p) return null;
  const list = p[humor];
  const t = list[Math.floor(Math.random() * list.length)];
  return { text: t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''), mood: p.mood };
}
