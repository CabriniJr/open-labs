import { expect, test } from "@playwright/test";
import { cruzamentos as cruzamentosDe, meada } from "@ovh/depth-ui";
import { HANDBOOKS } from "../src/data/handbooks.js";

/**
 * Quanto espaguete cada figura tem, medido no que foi desenhado.
 *
 * "Está bagunçado" é gosto, e gosto não segura nada: a próxima vista nasce um
 * pouco pior, ninguém sabe dizer o quanto, e três meses depois o desenho é uma
 * meada. Aqui o número sai dos `path` que a página realmente pintou — não de
 * uma rota recalculada, que seria um segundo roteador discordando do primeiro
 * exatamente no dia em que o primeiro piorasse.
 *
 * **Os orçamentos não são metas, são tetos do que existe hoje.** Baixá-los é
 * trabalho; estourá-los sem querer é o que este arquivo impede. E
 * `sobreposicoes` é zero em toda vista, e continua zero: dois fios um por cima
 * do outro são desenhados como um só, e o leitor vê uma ligação onde há duas —
 * a mesma espécie da linha que atravessa uma caixa e parece entrar nela.
 */

/**
 * O escopo de um fio: a pilha de interiores em que ele foi desenhado.
 *
 * Um interior é um **espaço de coordenadas próprio** — ele é escalado e
 * transladado para dentro da caixa dona. Dois fios de caixas diferentes podem
 * ter o mesmo `d` e não se tocarem na tela, e medi-los juntos não mede o
 * desenho: mede um encontro que só existe na string.
 *
 * Isso não era hipotético. A vista do processo do lab dos provedores desenha os
 * três provedores, e as três views de provider compartilham moldura, faixas e
 * colunas de propósito — é a regra R3, e é ela que entrega a assimetria por
 * superposição. O preço é que os interiores saem com paths idênticos, e a
 * medida sem escopo acusava dezoito sobreposições cegas onde não há uma.
 */
async function fios(page: import("@playwright/test").Page) {
  const lidos = await page.locator(".dui-stage__fio").evaluateAll((nos) =>
    nos.map((n) => {
      const escopo: string[] = [];
      let cursor: Element | null = n.parentElement;
      while (cursor !== null) {
        if (cursor.classList.contains("dui-stage__interior")) {
          escopo.push(cursor.getAttribute("data-dentro") ?? "?");
        }
        cursor = cursor.parentElement;
      }
      return {
        de: n.getAttribute("data-de") ?? "",
        para: n.getAttribute("data-para") ?? "",
        d: n.querySelector(".dui-stage__trilho")?.getAttribute("d") ?? "",
        escopo: escopo.join("/"),
        linha: n.getAttribute("data-linha") ?? "data",
      };
    }),
  );
  const uteis = lidos.filter((f) => f.d !== "");
  expect(uteis.length, "nenhum fio na tela: a medida não mediu nada").toBeGreaterThan(0);
  return uteis;
}

/**
 * Sobreposição cega: dois fios um por cima do outro **sem ponta em comum**.
 *
 * A distinção não é preciosismo, é a diferença entre duas coisas. Dois fios que
 * saem da mesma porta compartilham o começo do caminho: isso é topologia real,
 * é o leque, e o desenho o marca com o pontinho de junção. Dois fios que nada
 * têm a ver andando pela mesma reta é ambiguidade pura — nenhum ponto explica
 * aquilo, e o leitor lê uma ligação que não existe.
 */
interface FioMedido {
  readonly de: string;
  readonly para: string;
  readonly d: string;
  readonly escopo: string;
  /** Em que plano ele foi desenhado: a esteira, ou o circuito por cima dela. */
  readonly linha: string;
}

/** Os fios agrupados pelo espaço de coordenadas em que foram desenhados. */
function porEscopo(medidos: readonly FioMedido[]): readonly (readonly FioMedido[])[] {
  const grupos = new Map<string, FioMedido[]>();
  for (const fio of medidos) {
    const lista = grupos.get(fio.escopo) ?? [];
    lista.push(fio);
    grupos.set(fio.escopo, lista);
  }
  return [...grupos.values()];
}

function cegas(medidos: readonly FioMedido[]): number {
  let cegas = 0;
  for (const grupo of porEscopo(medidos)) {
    for (let i = 0; i < grupo.length; i += 1) {
      for (let j = i + 1; j < grupo.length; j += 1) {
        const a = grupo[i]!;
        const b = grupo[j]!;
        if (a.de === b.de || a.para === b.para || a.de === b.para || a.para === b.de) continue;
        cegas += meada([a.d, b.d]).sobreposicoes;
      }
    }
  }
  return cegas;
}

/*
 * Os números são o que existe hoje, medido — não são metas, e não têm folga.
 * Folga é onde a próxima piora se esconde: com ela, o desenho degrada até o
 * teto sem ninguém ver, e o teto vira a descrição do estrago.
 *
 * Eles já foram 16, 28 e 4. O somador de quatro bits cruzava quase o dobro do
 * caminho de dados inteiro, que é uma figura muito maior — e a dívida inteira
 * era uma regra faltando, não um layout ruim: as pontas dos fios não miravam
 * nada, e um leque sem ordem tranca sozinho.
 */
const TETOS = [
  { lab: "labs/cpu/", nome: "o caminho de dados inteiro", cruzamentos: 15 },
  // Cinco, e não quatro: as duas parcelas que entram em cada bit eram
  // desenhadas uma por cima da outra, e viravam uma linha só. Separá-las
  // acrescentou UM cruzamento e tirou quatro ligações que o leitor não podia
  // ver — o número subiu porque o desenho passou a dizer a verdade sobre
  // quantas linhas existem.
  { lab: "labs/gates/", nome: "o somador de quatro bits", cruzamentos: 5 },
  { lab: "labs/rpn/", nome: "a máquina de pilha", cruzamentos: 4 },
  { lab: "labs/micro/", nome: "o sistema do genérico", cruzamentos: 5 },
  // Um, e não zero: os três sinais que saem da API para os três provedores eram
  // desenhados como UMA linha, e o interior mostrava três entradas nascendo do
  // nada. Abertos, os três se abrem em leque e um deles cruza. Um cruzamento é o
  // preço de duas ligações que existiam e não podiam ser vistas.
  { lab: "labs/providers/", nome: "o processo instrumentado", cruzamentos: 1 },
  /*
   * Os dois labs novos da apostila v1. O da anatomia tem quatro cruzamentos e
   * eles são estruturais: quatro serviços exportando para um backend que fica
   * embaixo de todos é um leque que converge, e leque que converge cruza.
   */
  { lab: "labs/three-pillars/", nome: "os três gravadores", cruzamentos: 0 },
  /*
   * Dois, e eles são o mesmo defeito estrutural do lab do Collector com um
   * produtor a mais: TRÊS nós jogam fora (o head sampler e os dois gateways) e
   * o contador de descarte é um só, embaixo. A linha que desce do gateway de
   * cima até ele atravessa a fileira do gateway de baixo, e a do head atravessa
   * o caminho do balanceador — leque que converge cruza.
   *
   * Dava para zerar dando um contador a cada um, e seria pior pela mesma razão
   * de lá: ensinaria que a perda de head sampling e a de tail sampling são
   * contadas em lugares diferentes, quando a pergunta que o lab existe para
   * responder é justamente qual dos dois jogou fora o trace que faltou.
   */
  { lab: "labs/head-vs-tail-sampling/", nome: "head e tail sampling", cruzamentos: 2 },
  { lab: "labs/anatomy-of-a-trace/", nome: "a anatomia de um trace", cruzamentos: 4 },
  /*
   * Um, e ele é estrutural: as duas pipelines são fileiras PARALELAS e o
   * contador de descarte é o único nó que as duas compartilham, embaixo das
   * duas. A linha que desce da fileira de cima até ele atravessa a de baixo, e
   * isso é leque que converge — a mesma razão dos quatro da anatomia.
   *
   * Dava para zerar movendo o contador para fora, e seria pior: um contador por
   * fileira deixaria o desenho mais simétrico e ensinaria que a perda de cada
   * pipeline é contada em lugares diferentes, que não é o que o Collector faz.
   */
  { lab: "labs/collector-pipeline/", nome: "a pipeline do collector", cruzamentos: 1 },
  /*
   * Zero, e aqui o número é o argumento: a tese do lab é que o parsing
   * acontece numa estação, e um desenho em linha reta é o que diz isso. As
   * duas linhas entre o nível do meio e o indexador saem de portas diferentes
   * e chegam na mesma caixa sem se cruzar, porque elas não são rotas
   * alternativas — são naturezas diferentes de carga, e só uma viaja por run.
   * O dia em que este número subir, o desenho deixou de ser uma esteira.
   */
  { lab: "labs/splunk-ingest/", nome: "a ingestão do Splunk", cruzamentos: 0 },
  // Zero, e aqui é mais fácil que no outro: a escada dos baldes é uma corrente
  // de quatro estados em que cada caixa tem um sucessor só. Um cruzamento aqui
  // significaria que alguém desenhou um atalho — e atalho entre estados de
  // balde é justamente o que não existe.
  { lab: "labs/splunk-buckets/", nome: "a escada dos baldes", cruzamentos: 0 },
  // A landing: o herói roda o mesmo motor e entra na mesma medida. Três caixas
  // em fila não têm por que cruzar — e é justamente por ser óbvio que o teto
  // fica escrito: o dia em que ele subir, subiu por alguma coisa.
  { lab: "", nome: "o herói da landing", cruzamentos: 0 },
] as const;

/**
 * Abre a página do teto e espera o palco existir.
 *
 * O herói da landing é ilha `client:visible`: só hidrata quando entra na tela, e
 * o palco só existe depois de hidratar. Nos labs a ilha é `client:only` e já
 * nasce na dobra, então rolar é coisa da landing.
 */
async function abrirOPalco(page: import("@playwright/test").Page, lab: string) {
  await page.goto(lab);
  if (lab === "") {
    await page.locator("astro-island:has(.hero-sim)").scrollIntoViewIfNeeded();
  }
  await expect(page.locator(".dui-stage")).toBeVisible({ timeout: 15_000 });
}

for (const teto of TETOS) {
  test(`${teto.nome} não vira meada`, async ({ page }) => {
    await abrirOPalco(page, teto.lab);
    // Contagem, e não visibilidade: um fio perfeitamente reto é uma linha
    // horizontal, e a caixa dela tem altura zero — o que a checagem de
    // visibilidade chama de escondido. Depois que a saída passou a mirar o
    // destino, fio reto virou o caso comum, que é justamente o que se queria.
    await expect
      .poll(async () => page.locator(".dui-stage__trilho").count(), { timeout: 10_000 })
      .toBeGreaterThan(0);

    const medidos = await fios(page);
    // Cruzamento também é por escopo, e pelo mesmo motivo: duas linhas de
    // espaços de coordenadas diferentes não se cruzam na tela.
    const cruzamentos = porEscopo(medidos).reduce(
      (total, grupo) => total + meada(grupo.map((f) => f.d)).cruzamentos,
      0,
    );

    expect(cegas(medidos), "fios sem ponta em comum andando pela mesma reta").toBe(0);
    expect(cruzamentos, `cruzamentos em ${teto.nome}`).toBeLessThanOrEqual(teto.cruzamentos);

    // Onde há tronco compartilhado, tem de haver ponto: é o que separa
    // "ligados" de "só passando por cima".
    const compartilham = porEscopo(medidos).some((grupo) =>
      grupo.some((a, i) =>
        grupo.slice(i + 1).some((b) => a.de === b.de && meada([a.d, b.d]).sobreposicoes > 0),
      ),
    );
    if (compartilham) {
      // Existência, e não visibilidade: um `<circle>` de raio 2.6 dentro de um
      // SVG escalado confunde a checagem de visibilidade, e o que se afirma
      // aqui é que a marca FOI desenhada onde há tronco compartilhado.
      expect(
        await page.locator(".dui-stage__juncao").count(),
        "tronco compartilhado sem ponto de junção",
      ).toBeGreaterThan(0);
    }
  });
}

/**
 * As bocas do túnel, no espaço de coordenadas em que foram desenhadas.
 *
 * Mesma leitura de escopo dos fios, e pelo mesmo motivo: uma boca de dentro de
 * um interior não explica um cruzamento de fora, por mais que os números
 * batam.
 */
async function bocas(page: import("@playwright/test").Page) {
  return page.locator(".dui-stage__boca").evaluateAll((nos) =>
    nos.map((n) => {
      const escopo: string[] = [];
      let cursor: Element | null = n.parentElement;
      while (cursor !== null) {
        if (cursor.classList.contains("dui-stage__interior")) {
          escopo.push(cursor.getAttribute("data-dentro") ?? "?");
        }
        cursor = cursor.parentElement;
      }
      const t = n.getAttribute("transform") ?? "";
      const m = /translate\(([-\d.]+) ([-\d.]+)\)/u.exec(t);
      return {
        tunel: n.getAttribute("data-tunel") ?? "",
        x: Number(m?.[1] ?? Number.NaN),
        y: Number(m?.[2] ?? Number.NaN),
        escopo: escopo.join("/"),
      };
    }),
  );
}

/*
 * O túnel: onde dois fios se cruzam, um mergulha e reaparece.
 *
 * A convenção que respondia isto antes era a AUSÊNCIA do pontinho de junção —
 * certa, e muda para quem não a conhece. Estes dois testes cobram a troca da
 * ausência por uma figura, e cobram o par: uma boca sozinha é um fio que parece
 * ter acabado, que é a "quebra" que o round veio matar.
 *
 * Note o que eles NÃO fazem: mexer nos tetos acima. Túnel resolve a leitura, não
 * o orçamento — se ele abatesse, a saída barata para uma vista embaralhada
 * passaria a ser tunelar em vez de reorganizar. E, como o vazio é máscara e o
 * `d` continua inteiro, a medida lá em cima nem fica sabendo que ele existe.
 */
for (const teto of TETOS) {
  test(`${teto.nome}: nenhum cruzamento fica nu`, async ({ page }) => {
    await abrirOPalco(page, teto.lab);
    await expect
      .poll(async () => page.locator(".dui-stage__trilho").count(), { timeout: 10_000 })
      .toBeGreaterThan(0);

    const medidos = await fios(page);
    const desenhadas = await bocas(page);

    for (const grupo of porEscopo(medidos)) {
      const escopo = grupo[0]?.escopo ?? "";
      const daqui = desenhadas.filter((b) => b.escopo === escopo);
      // Entre iguais, e só entre iguais: o túnel responde "estes dois se
      // falam?", e essa pergunta não existe entre uma esteira e o circuito que
      // passa por cima dela — ali são duas alturas, e a altura já respondeu.
      // O cruzamento continua contado no teto acima; ele só não é ambiguidade.
      const planos = [...new Set(grupo.map((f) => f.linha))];
      for (const plano of planos)
      for (const c of cruzamentosDe(grupo.filter((f) => f.linha === plano).map((f) => f.d))) {
        // A boca fica a até uma folga do cruzamento, e a folga vale no máximo o
        // meio-túnel mais a distância entre dois cruzamentos que se juntaram.
        const cobre = daqui.some((b) => Math.abs(b.x - c.x) <= 24 && Math.abs(b.y - c.y) <= 24);
        expect(cobre, `cruzamento nu em ${c.x},${c.y} de ${teto.nome}`).toBe(true);
      }
    }

    // Boca vem em par. Uma sozinha é a quebra.
    const porTunel = new Map<string, number>();
    for (const b of desenhadas) {
      const chave = `${b.escopo}|${b.tunel}`;
      porTunel.set(chave, (porTunel.get(chave) ?? 0) + 1);
    }
    for (const [tunel, quantas] of porTunel) {
      expect(quantas % 2, `o túnel de ${tunel} tem ${quantas} bocas`).toBe(0);
    }
  });
}


/**
 * A guarda contra a lista de tetos envelhecer.
 *
 * `TETOS` é escrita à mão, e tem de ser: o número de cruzamentos de cada
 * desenho é uma MEDIÇÃO daquele desenho, e não há de onde derivá-la. O que dá
 * para derivar é a lista de labs — e sem isto um lab novo entra no repositório,
 * ninguém lembra deste arquivo, e o desenho dele nunca é medido. O verde
 * continua verde cobrindo os antigos, que é o defeito que este repositório já
 * pagou em outras guardas.
 *
 * A fonte é o **catálogo**, e era o roadmap até 19/10/2026. A troca tem razão
 * mecânica: o roadmap só existe para os dois handbooks mais antigos — é o `map`
 * com coordenadas, que é a lacuna declarada do contrato em arquivo. Um handbook
 * submetido não tem mapa nenhum, então um lab dele passava inteiro por fora
 * desta varredura, e por fora da de rolagem horizontal. O catálogo tem os labs
 * dos dois tipos de handbook, e é lá que `status: "available"` significa "tem
 * página".
 */
const PUBLICADOS: readonly string[] = [
  ...new Set(
    HANDBOOKS.flatMap((h) => h.labs)
      .filter((lab) => lab.status === "available" && (lab.href ?? "#") !== "#")
      .map((lab) => `${(lab.href ?? "").replace(/\/$/u, "")}/`),
  ),
].sort();

/**
 * Labs que **não têm palco**, e por isso não têm desenho para medir.
 *
 * Não é isenção: é a ADR §9 aparecendo na suíte. Um lab cujo assunto não é
 * fluxo com camadas é um lab PhET-like, e a ADR é explícita sobre o que ele não
 * deve ter — "sem árvore de composição, sem palco, sem `kinds`". Medir
 * cruzamento de fio num lab sem fio não é uma medida mais fraca, é uma medida
 * sem objeto.
 *
 * E a entrada aqui é VERIFICADA: o teste abaixo cobra que a página destes labs
 * de fato não tenha `.dui-stage`. No dia em que um deles ganhar palco, ele cai
 * pedindo um teto — que é o contrário de uma lista que silencia.
 */
const SEM_PALCO: ReadonlySet<string> = new Set([
  "labs/cardinality-and-the-bill/",
  /*
    O lab do ciclo de vida do Pod, que chegou pelo main em 19/10/2026 — e ele
    entrou nesta varredura porque a lista de publicados passou a sair do
    catálogo em vez do roadmap, no mesmo dia. Foi a primeira coisa que a troca
    pegou, e pegou um lab de outro handbook submetido, que é exatamente o que
    ela existe para fazer.

    Ele é declaradamente fora do motor de fluxos: um modelo de estado dirigido
    por manifesto, sem árvore de composição e sem palco. Medir cruzamento de
    fio num lab sem fio não é uma medida mais fraca, é uma medida sem objeto —
    e o teste abaixo CONFIRMA a ausência de palco em vez de acreditar nesta
    linha.
  */
  "labs/pod-lifecycle/",
  /*
    O primeiro lab do palco animado (`@ovh/motion`), 03/11/2026. Ele tem palco,
    mas não o de fluxos: é um diagrama de sequência gerado de um modelo de
    propagação, com raias fixas e mensagens horizontais — não há roteamento de
    fio para cruzar. A medida de cruzamentos é do roteador do `depth-ui`, e o
    teste abaixo confirma que esta página não tem `.dui-stage`.
  */
  "labs/hard-context-and-baggage/",
  // O segundo lab do palco animado, pelo mesmo motivo: filme com vista
  // isométrica, sem o roteador de fios do `depth-ui`.
  "labs/agent-or-gateway/",
  // Filme com vista isométrica e um analisador de bytes em React: os blocos
  // são campos em ordem de byte, sem fio roteado para cruzar.
  "labs/reading-an-otlp-payload/",
  // Filme + simulação React livre, 04/11/2026: o assunto é um redutor
  // (agregador com temporalidade; contexto por thread), sem fio roteado.
  "labs/the-shape-of-a-metric/",
  "labs/a-log-that-knows-its-trace/",
  "labs/propagating-through-a-queue/",
  "labs/manual-spans/",
  "labs/backpressure-and-drops/",
  "labs/zero-code-instrumentation/",
  "labs/host-and-kubernetes-signals/",
  "labs/disconnected-signals/",
  "labs/the-rollout/",
  // A rede do telecentro (handbook de redes, 08/11/2026): filme com vista
  // isométrica e simulação React; os fios são cabos fixos de uma topologia
  // pequena, sem roteador de fios do `depth-ui`.
  "labs/telecentro-network/",
  // O banco do telecentro (handbook de bancos de dados, 09/11/2026): filme com
  // vista Diagrama em SVG próprio (as ligações são as chaves estrangeiras,
  // calculadas pelo modelo) e vista isométrica; simulação React. Nenhum fio
  // roteado pelo `depth-ui`.
  "labs/telecentro-database/",
  // Os outros dois labs do handbook de bancos de dados (10/11/2026): filme do
  // `@ovh/motion` (pares de um JOIN; tabelas da planilha à 3FN) e simulação
  // React em listas e tabelas HTML. Nenhum fio roteado pelo `depth-ui`.
  "labs/join-by-hand/",
  "labs/normalize-a-spreadsheet/",
  // O curso de algoritmos (09/11/2026): filmes do `@ovh/motion` (o mapa com
  // vista isométrica) e simulações React em SVG livre — barras, gráfico log-log,
  // editor de grafo, mapa e moedas. Nenhum fio roteado pelo `depth-ui`.
  "labs/how-work-grows/",
  "labs/sorting-race/",
  "labs/what-is-a-graph/",
  "labs/shortest-path/",
  "labs/greedy-change/",
  // A mochila da sessão (11/11/2026): filme do `@ovh/motion` com a tabela 2D e
  // simulação React em tabela HTML. Nenhum fio roteado pelo `depth-ui`.
  "labs/knapsack-session/",
  // O lab de ciência de dados (18/11/2026): filme do `@ovh/motion` com pontos e
  // a matriz de confusão, simulação React em tabelas e SVG livre.
  "labs/who-comes-back/",
  // A fila (11/11/2026): filme do `@ovh/motion` com as duas estruturas e
  // simulação React (vagas em HTML, lotação em SVG). Nenhum fio do `depth-ui`.
  "labs/fifo/",
  // O controle de congestionamento (handbook de redes, 03/12/2026): filme do
  // `@ovh/motion` com planta plana e isométrica e simulação React com o gráfico
  // cwnd × RTT em SVG livre. Três peças fixas e duas ligações, sem `depth-ui`.
  "labs/congestion-window/",
]);

test("todo lab publicado COM palco tem teto de cruzamentos medido", () => {
  const medidos = new Set(TETOS.map((t) => t.lab).filter((l) => l !== ""));
  const faltando = PUBLICADOS.filter((lab) => !medidos.has(lab) && !SEM_PALCO.has(lab));
  expect(
    faltando,
    "um lab publicado não tem teto de cruzamentos. O desenho dele nunca foi " +
      "medido: acrescente-o a `TETOS` neste arquivo, com o número que a medição " +
      "der e a razão dele por escrito. Se ele não tem palco (ADR §9), acrescente-o " +
      "a `SEM_PALCO`.",
  ).toEqual([]);
});

for (const lab of [...SEM_PALCO]) {
  test(`${lab} está em SEM_PALCO, e a página confirma que não tem palco`, async ({ page }) => {
    // A afirmação, e não a isenção. Sem isto, `SEM_PALCO` seria um jeito de
    // tirar um lab da medição escrevendo o nome dele numa lista.
    await page.goto(lab);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator(".dui-stage")).toHaveCount(0);
  });
}
