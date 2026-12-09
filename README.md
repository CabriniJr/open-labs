# OpenLabs

## Global Solution 2026.2 · CitizenTech — OpenLabs no Telecentro

**Equipe 10** · Engenharia de Software, 2º ano · FIAP

**Integrantes:** Anthony Sforzin, Bruno Koeke, Luigi Mendes Cabrini e Rogério Cruz Arroyo. Os RMs estão nos arquivos de cada entrega, que ficam fora do Git.

### Ficha da CitizenTech

| | |
|---|---|
| **Nome da CitizenTech** | OpenLabs no Telecentro |
| **Cidade e bairro** | São Paulo (SP), Jardim Ângela, no Telecentro Jardim Ângela |
| **Cidadão beneficiado** | Quem não tem computador nem internet em casa e quer aprender tecnologia: estudantes de escola pública, jovens e adultos da comunidade. |
| **Problema, em uma frase** | O ensino de tecnologia gratuito e prático não chega a quem mais precisa dele. |
| **Como funciona** | Um telecentro comunitário oferece Wi-Fi gratuito e computadores. O OpenLabs roda no servidor local, com laboratórios interativos que funcionam mesmo sem internet. |
| **O que cada parte faz** | A rede separa equipe, Wi-Fi público e servidores e protege o servidor do OpenLabs. O banco guarda telecentros, alunos, labs e avaliações. A API publica esses dados. O handbook de algoritmos também vem em Python, com os mesmos dados e números dos labs, e a análise de dados prevê nota e retorno. |
| **Link do repositório** | https://github.com/CabriniJr/open-labs · API: https://github.com/Bkfighte/openlabs-telecentro-api · site: https://cabrinijr.github.io/open-labs/ |
| **Indicador de impacto** | Alunos ativos por telecentro e avaliações concluídas por mês; % da cidade a até 15 min a pé de um telecentro; retorno em 7 dias. |
| **ODS conectados** | ODS 4 (educação de qualidade), ODS 9 (inovação e infraestrutura), ODS 10 (redução das desigualdades), ODS 11 (cidades e comunidades sustentáveis). |

### As entregas neste repositório

| disciplina | pasta | o que gerar | no OpenLabs |
|---|---|---|---|
| Database Design | [`database/`](database/README.md) | `node database/gerar.mjs --pdf` + os três `.sql` | [`/labs/telecentro-database/`](https://cabrinijr.github.io/open-labs/labs/telecentro-database/) |
| Network Architect Solutions | [`labs/telecentro-network/`](labs/telecentro-network/README.md) | `node labs/telecentro-network/entrega/gerar-pdf.mjs` + `telecentro-equipe-10.pkt` | [`/labs/telecentro-network/`](https://cabrinijr.github.io/open-labs/labs/telecentro-network/) |
| Dynamic Programming | [`programacao-dinamica/`](programacao-dinamica/README.md): o handbook de algoritmos em Python | `python programacao-dinamica/empacotar.py` → ZIP (com o site, para `python main.py --servir`) | [`/handbooks/algorithms/`](https://cabrinijr.github.io/open-labs/handbooks/algorithms/) |
| Data Science & Statistical Computing | [`data-science/`](data-science/README.md) | `python data-science/empacotar.py` → ZIP (notebook, CSV, TXT) + `node data-science/gerar_pdf_openlabs.mjs` | [`/labs/who-comes-back/`](https://cabrinijr.github.io/open-labs/labs/who-comes-back/) |
| Domain Driven Design – Java | [`api/`](api/README.md) | `./mvnw test` · deploy: [Render](https://openlabs-telecentro-api.onrender.com/swagger-ui.html) · repo congelado: [Bkfighte/openlabs-telecentro-api](https://github.com/Bkfighte/openlabs-telecentro-api) | [Swagger UI](https://openlabs-telecentro-api.onrender.com/swagger-ui.html) |

Os nomes e RMs entram nos documentos a partir de um arquivo local, `database/entrega/equipe.json`, que fica fora do Git. Todos os geradores o leem.

---

Handbooks that run. Flow scenarios use a compositional engine and a canonical
Mermaid contract; stateful experiments and direct manipulation use the model
that fits the subject. You experiment with the mechanism instead of only
reading about it.

O **OpenTelemetry Visual Handbook** (`otel.model`) vai do grafo de
serviços até os bytes no fio, e o **CPU Visual Handbook** (`cpu.model`) vai do
diagrama de blocos até o transistor. Há também **Algorithms** (a máquina RPN) e
o **Kubernetes Visual Handbook**, com a POC de Pod lifecycle a partir de manifesto,
em um modelo de estado independente do motor de fluxos. O motor não sabe qual é o assunto — é isso
que faz o segundo handbook custar menos que o primeiro.

Todo handbook tem a mesma anatomia: **roadmap** (a ordem em que os conceitos se
sustentam), **artigos** e **labs**.

**https://cabrinijr.github.io/open-labs/** — o site canônico, publicado pelo
GitHub Pages a partir de `main`.

## Why

Most material on a technical subject shows a diagram and a config file. In a
compositional flow lab, the diagram **is** the running mechanism: the same state seen from more than
one depth: only the leaves have behaviour, and everything above is the result of
running what is inside it. What you read at the bottom is what produced the picture
at the top.

That is why the engine knows nothing about the subject. `otel.model` goes from the
service graph down to the OTLP payload, with a `docker compose` beside each lab so you
can check the model against a real Collector. `cpu.model` goes from the block diagram
down to the transistor, and takes assembly as its input. Same engine — and the second
handbook is where we find out whether the first one leaked domain into it.

## Writing a scenario — the skeleton in Mermaid

The topology of a lab lives in a `.mmd` file: nodes, channels, ports, the family
of each piece. Mermaid renders in GitHub without a build, so the skeleton reads
on the diff before anyone opens the site. The engine then puts drawing and
behaviour on top — `step` functions in TypeScript, injected into the compiler as
`overrides` by id. One source of truth for structure, one source of truth for
behaviour, and nothing in between inventing coordinates.

```mermaid
flowchart LR
  requests([requests]):::source
  service[service]:::router
  trace-store[(trace-store)]:::store
  metric-store[(metric-store)]:::store
  log-store[(log-store)]:::store

  requests -- "request" --> service
  service -- "trace:span"         --> trace-store
  service -- "metric:measurement" --> metric-store
  service -- "log:record"         --> log-store
```

Spec: [`docs/superpowers/specs/2026-09-16-mermaid-como-esqueleto-design.md`](docs/superpowers/specs/2026-09-16-mermaid-como-esqueleto-design.md).
The parser and the compiler live in [`packages/mermaid-skeleton`](packages/mermaid-skeleton).

## Layout

| Path | What lives there |
|---|---|
| `apps/site` | The Astro site: content, pages, one scenario per lab |
| `apps/runner` | Portable compiled host for runnable handbook deliveries |
| `packages/handbook-format` | Versioned content, lab and delivery contracts; standalone authoring SDK |
| `packages/handbook-catalog` | Reviewed adapters and runtime capabilities installed in the static host |
| `packages/depth-core` | The deterministic engine. Knows no domain at all — two guard lists prove it |
| `packages/depth-ui` | Visual primitives. Also domain-neutral |
| `packages/mermaid-skeleton` | Reads a `.mmd` and compiles it into a `WorldSpec` the engine runs. Also domain-neutral |
| `packages/model-format` | The YAML `.modelet` format for component composition. Also domain-neutral |
| `packages/motion` | Domain-neutral animated stage: timeline, choreography tools, camera, chapter player |
| `packages/interactive-core` | Domain-neutral event/snapshot runtime for experiments outside the flow engine |
| `packages/kubernetes-domain` | Manifest-driven Pod lifecycle, reconciliation and resource reservations |
| `packages/otel-domain` | The only place OpenTelemetry exists: OTLP types, `traceparent` |
| `packages/cpu-domain` | The only place a register exists: the RV32I subset, the assembler, the datapath |
| `labs/<slug>` | The real counterpart: compose, native manifests and verification steps |
| `sre-journey` | O jogo de plataforma (Linux → containers → Kubernetes) com máquinas de verdade. Mora no repositório próprio: **[CabriniJr/sre-journey](https://github.com/CabriniJr/sre-journey#baixar-e-jogar)**. Aqui fica só a [página de apresentação](apps/site/src/pages/sre-journey.astro). |
| `docs/` | Specs, ADRs, the design canvas, and the authoring guide |

The boundary between engine and domain is enforced by `pnpm boundaries` in CI,
not by discipline — the engine is meant to outlive this one subject.

## Development

```bash
pnpm install
pnpm dev          # http://localhost:4321
pnpm test         # unit tests
pnpm boundaries   # engine/domain boundary check
pnpm typecheck
pnpm build
```

For authoring outside this checkout, `pnpm sdk:pack` builds installable alpha
tarballs for the authoring SDK and the independent state runtime;
`pnpm sdk:smoke` proves they work in a separate project. See
[Independent handbook authoring](docs/standalone-authoring.md). Content bundles
carry articles and lab requirements; lab implementations are supplied by the host.

The alpha **Handbook Studio** at `/studio/` provides local curriculum and article
editing, learner preview, contract diagnostics, source ZIPs and bundle export.
It also prepares an authoring brief for use with your assistant. See the
[Studio guide](docs/studio.md).

The hamburger settings menu selects English or Brazilian Portuguese and light,
dark or system appearance. Local language packs cover the published content,
Studio and assessments, including the independent host. Native code, manifests
and Mermaid contracts retain their source form. See [Language and appearance](docs/localization.md).

Interactive assessments add end-of-lab checkpoints and a final handbook exam,
with five question types, points, objective breakdowns and explained resolutions
after submission. The Studio supports question-bank sources, educator review
and local attempt reports. Kubernetes is the first authored example; other
handbooks show their assessment status. See [Interactive assessments](docs/assessments.md).

The Studio's **Delivery** panel downloads a runnable release with validated
content, pinned labs and integrity checks. You can also build one locally:

```sh
pnpm delivery:build --handbook kubernetes --version 0.1.0
cd dist/deliveries/kubernetes-0.1.0
node serve.mjs
```

Recipients only need Node.js 24; an existing HTTPS static host also works.
See [Runnable handbook deliveries](docs/delivery.md) for private hosting and
the current three-adapter host.

## Deploy

O caminho-base não é constante: quem chama o build declara onde o site vai servir.

| Destino | Comando | Onde serve |
|---|---|---|
| GitHub Pages (canônico) | `PUBLIC_BASE_PATH=/open-labs/ PUBLIC_SITE_URL=https://cabrinijr.github.io pnpm build` | `/open-labs/` |
| Local / domínio próprio | `pnpm build` | raiz |

O deploy sai de `.github/workflows/deploy.yml`, que roda em cada push em `main` e
publica `apps/site/dist` no ambiente `github-pages`. A alavanca do caminho-base
continua porque a decisão de onde servir é de quem chama o build; toda URL interna
do site precisa passar por `import.meta.env.BASE_URL`, e caminho absoluto cravado
funciona local e quebra em qualquer subdiretório.

Writing a lab: see [`docs/authoring.md`](docs/authoring.md).

## Sources

Technical claims come from the [OpenTelemetry specification](https://opentelemetry.io/docs/specs/)
and the official documentation, linked inline. The teaching order follows
*Learning OpenTelemetry* by Ted Young and Austin Parker (O'Reilly, 2024); no text
from the book is reproduced here.

Built with Claude.

## License

Code is [Apache-2.0](LICENSE). Editorial content — everything under `docs/`, plus lab
prose, labels and `teaches` fields — is [CC BY-SA 4.0](LICENSE-content). Two licences
because the engine is meant to be reused as a library and the teaching material is meant
to be reused as teaching material.
