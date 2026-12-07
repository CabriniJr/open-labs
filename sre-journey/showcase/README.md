# Showcase: o SRE Journey jogando sozinho

Uma demonstração automática para apresentar o jogo como opção de onboarding e
treinamento. O script abre o jogo, faz login, atende o mentor e joga três
missões no ritmo de uma pessoa, com legendas na tela explicando o que está
acontecendo:

| # | missão | nível | o que mostra |
|---|---|---|---|
| 1 | Texto e pipes | tutorial (Linux) | a aula antes do desafio; investigar um `acesso.log` com `grep`, `cut`, `sort`, `uniq`; o erro de novato e o mentor corrigindo na hora |
| 2 | Quando uma peça cai | Ato 1 (Kubernetes) | k3s de verdade; `ImagePullBackOff` × `CrashLoopBackOff`; status → describe → logs; corrigir o arquivo, não o cluster |
| 3 | Black Friday na Nuvenzinha | Ato 3 (produção) | o prod da empresa (Argo CD, Gitea, Prometheus, Alertmanager, Grafana); o alerta `CheckoutComErro` tocando; achar o commit ruim no git; corrigir por GitOps; esperar o alerta baixar |

Nada é vídeo pronto nem simulação: o script digita os comandos nos terminais
das máquinas (containers e Kubernetes de verdade) e o jogo julga pelo
resultado.

## Rodar

Precisa do jogo rodando, do Node 22+ e do Playwright (uma vez):

```bash
npm i -D playwright && npx playwright install chromium
```

Use um HOME separado para o showcase não misturar com o seu progresso, e
`-tudo-liberado` para abrir as fases do Ato 3 direto:

```bash
cd sre-journey
HOME=$HOME/.sj-showcase ./bin/sre-journey -addr 127.0.0.1:7779 -tudo-liberado &
```

**Para apresentar ao vivo** (abre uma janela do Chromium; no WSL aparece pelo
WSLg, no Windows 11):

```bash
SJ_AO_VIVO=1 SJ_URL=http://127.0.0.1:7779/ node showcase/showcase.cjs
```

**Para gravar um vídeo** (sem janela; o vídeo sai em `showcase/saida/`):

```bash
SJ_URL=http://127.0.0.1:7779/ node showcase/showcase.cjs
node showcase/editar.cjs        # acelera as esperas e gera sre-journey-showcase.mp4 (precisa do ffmpeg)
```

Opções: `SJ_MISSOES=1,2` (só algumas), `SJ_RITMO=0.6` (mais rápido),
`SJ_USUARIO=Fulano` (o nome do login), `SJ_SAIDA=pasta`.

## Quanto tempo leva

- Missões 1 e 2: uns 6 minutos no total, com o cluster subindo.
- Missão 3: na **primeira vez** o prod nasce (importa as imagens da
  plataforma, sobe Argo CD, Gitea e o monitoramento) e isso leva de 5 a 10
  minutos. Depois o prod fica de pé entre as fases. O alerta leva cerca de 1
  minuto para tocar e outro para baixar.
- No vídeo, o `editar.cjs` passa as esperas a 10x (com um selo "⏩ 10x" no
  canto), e o resultado fica com uns 12 minutos.

Dica para a apresentação: rode a missão 3 uma vez antes (`SJ_MISSOES=3`) para
o prod já estar de pé, e na hora rode tudo.

Pede uns 6 GB de RAM livres para o Docker por causa do prod (o jogo recusa
fases acima do teto de memória, `-memoria-max-mb`).
