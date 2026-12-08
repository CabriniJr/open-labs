// Showcase do SRE Journey: abre o jogo, faz login e joga três missões no
// ritmo de uma pessoa, com legendas na tela para quem está assistindo:
//
//   1. Linux (tutorial)       "Texto e pipes": achar nos logs quem derruba a loja
//   2. Kubernetes (Ato 1)     "Quando uma peça cai": dois Deployments quebrados
//   3. Prod (Ato 3)           "Black Friday na Nuvenzinha": alerta tocando no
//                             Alertmanager, commit ruim no git, Argo CD, Grafana
//                             sem dados; conserta pelo git e espera o alerta baixar
//
// Tudo é de verdade: containers, k3s, Prometheus, Alertmanager, Argo CD, Gitea.
// Nada aqui é vídeo pronto: o script digita os comandos e o jogo julga.
//
// Uso: veja showcase/README.md. Em resumo, com o jogo rodando numa porta:
//   SJ_URL=http://127.0.0.1:7777/ node showcase/showcase.cjs            (grava o vídeo)
//   SJ_AO_VIVO=1 SJ_URL=http://127.0.0.1:7777/ node showcase/showcase.cjs (janela, para apresentar)
//
// Variáveis: SJ_MISSOES=1,2,3 (quais jogar) · SJ_USUARIO (o login) · SJ_SAIDA
// (pasta do vídeo e das capturas) · SJ_RITMO (1 = ritmo de apresentação;
// 0.5 = mais rápido).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.SJ_URL || 'http://127.0.0.1:7777/';
const USUARIO = process.env.SJ_USUARIO || 'Onboarding';
const SAIDA = path.resolve(process.env.SJ_SAIDA || path.join(__dirname, 'saida'));
const AO_VIVO = process.env.SJ_AO_VIVO === '1';
const RITMO = Number(process.env.SJ_RITMO || 1);
const MISSOES = (process.env.SJ_MISSOES || '1,2,3').split(',').map(Number);
const W = 1600, H = 900;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms * RITMO));
fs.mkdirSync(SAIDA, { recursive: true });

// trechos de espera (o alerta subir, o Argo sincronizar): a edição acelera
// esses trechos no vídeo final (showcase/editar.sh lê este arquivo)
const esperas = [];
let t0 = Date.now();
const agora = () => (Date.now() - t0) / 1000;

(async () => {
  const b = await chromium.launch({ headless: !AO_VIVO, args: AO_VIVO ? ['--start-maximized'] : [] });
  const ctx = await b.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    ...(AO_VIVO ? {} : { recordVideo: { dir: SAIDA, size: { width: W, height: H } } }),
  });
  const p = await ctx.newPage();
  global.__pagina = p;
  t0 = Date.now();
  const erros = [];
  p.on('pageerror', (e) => erros.push(String(e)));

  // ---------- a legenda (para quem assiste) ----------
  await p.addInitScript(() => {
    const monta = () => {
      if (document.getElementById('sc-legenda')) return;
      const css = document.createElement('style');
      css.textContent = `
        #sc-legenda { position: fixed; left: 50%; bottom: 46px; transform: translateX(-50%); z-index: 2147483647; pointer-events: none;
          max-width: 1180px; padding: 12px 22px 13px; border-radius: 10px; background: rgba(8, 14, 28, .88); color: #fff;
          font: 500 19px/1.4 system-ui, "Segoe UI", sans-serif; box-shadow: 0 8px 30px #0008; border: 1px solid #ffffff22;
          transition: opacity .35s; opacity: 0; text-align: center; }
        #sc-legenda.on { opacity: 1; }
        #sc-legenda b { color: #7dd3fc; }
        #sc-legenda code { font: 16px "DejaVu Sans Mono", monospace; background: #ffffff1a; padding: 1px 6px; border-radius: 4px; }
        #sc-selo { position: fixed; top: 12px; right: 14px; z-index: 2147483647; pointer-events: none; padding: 6px 12px; border-radius: 8px;
          background: rgba(8, 14, 28, .85); color: #fff; font: 600 14px system-ui, sans-serif; letter-spacing: .02em; display: none; }
        #sc-selo i { font-style: normal; color: #fbbf24; }
        #sc-capa { position: fixed; inset: 0; z-index: 2147483647; display: none; place-items: center; text-align: center; color: #fff;
          background: radial-gradient(ellipse at 50% 40%, #12305e, #050a16 70%); font-family: system-ui, "Segoe UI", sans-serif; }
        #sc-capa.on { display: grid; }
        #sc-capa h1 { font-size: 58px; margin: 0 0 10px; letter-spacing: .02em; }
        #sc-capa h2 { font-size: 26px; font-weight: 500; color: #9cc6ff; margin: 0 0 26px; }
        #sc-capa p { font-size: 20px; color: #d6e4ff; max-width: 900px; margin: 6px auto; line-height: 1.45; }
        #sc-capa small { display: block; margin-top: 30px; color: #7f95b8; font-size: 15px; }`;
      document.head.appendChild(css);
      const l = document.createElement('div'); l.id = 'sc-legenda'; document.body.appendChild(l);
      const s = document.createElement('div'); s.id = 'sc-selo'; document.body.appendChild(s);
      const c = document.createElement('div'); c.id = 'sc-capa'; document.body.appendChild(c);
    };
    window.__sc = {
      legenda(html) { monta(); const l = document.getElementById('sc-legenda'); if (!html) { l.classList.remove('on'); return; } l.innerHTML = html; l.classList.add('on'); },
      selo(html) { monta(); const s = document.getElementById('sc-selo'); s.style.display = html ? 'block' : 'none'; s.innerHTML = html || ''; },
      capa(html) { monta(); const c = document.getElementById('sc-capa'); c.classList.toggle('on', !!html); c.innerHTML = html || ''; },
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
  });
  const legenda = (html, ms = 0) => p.evaluate((h) => window.__sc.legenda(h), html).then(() => sleep(ms));
  const selo = (html) => p.evaluate((h) => window.__sc.selo(h), html);
  const capa = (html, ms) => p.evaluate((h) => window.__sc.capa(h), html).then(() => sleep(ms));
  const espera = async (rotulo, fn) => { const ini = agora(); await fn(); esperas.push({ ini, fim: agora(), rotulo }); };

  // ---------- peças do jogo ----------
  const ok = async () => { for (let k = 0; k < 8 && await p.locator('.win.dialog button:has-text("OK")').count(); k++) { await p.click('.win.dialog button:has-text("OK")', { timeout: 3000 }).catch(() => {}); await sleep(300); } };
  let no = 'node-1';
  const digita = async (cmd, depois = 2500) => {
    await ok();
    await p.click(`.xp-term[data-node="${no}"]`);
    await p.keyboard.type(cmd, { delay: Math.max(8, 38 * RITMO) });
    await sleep(350);
    await p.keyboard.press('Enter');
    await sleep(depois);
  };
  const concluida = () => p.locator('.win:has-text("Fase concluída"), .rt-ok').count().then((n) => n > 0);
  const esperaConcluir = async (s) => { for (let k = 0; k < s && !(await concluida()); k++) await new Promise((r) => setTimeout(r, 1000)); return concluida(); };
  const fechaConcluida = async () => { await p.locator('.win:has-text("Fase concluída") button:has-text("OK")').first().click({ timeout: 5000 }).catch(() => {}); await sleep(600); };

  // abre a fase como um jogador: Níveis → cartão → a aula (Faculdade/PDI) → começar
  async function abreFase(titulo, primeiraMaquina) {
    await ok();
    if (await p.locator('.retro').count()) { await p.click('.rt-botoes button[title^="Desliga"]').catch(() => {}); await sleep(800); }
    if (!(await p.locator('.lv-card').count())) { await p.dblclick('.icons button.icon:has-text("Níveis")'); await sleep(1500); }
    const card = p.locator('.lv-card', { has: p.locator('.lv-t', { hasText: titulo }) }).first();
    await card.scrollIntoViewIfNeeded(); await sleep(800);
    await card.locator('.xpbtn').click();
    await p.waitForSelector('.fc-passos li', { timeout: 20000 });
    // passa pelas páginas da aula, devagar (é o que o novato estuda antes)
    const pags = await p.locator('.fc-passos li').count();
    for (let i = 1; i < pags; i++) { await sleep(2600); await p.click(`.fc-passos li >> nth=${i}`).catch(() => {}); }
    await sleep(2200);
    await p.click('.fc-app .lb-vai, button:has-text("Começar o desafio"), button:has-text("Começar a aula em par")');
    no = primeiraMaquina;
    // o terminal da fase anterior pode ainda estar na tela (mesma máquina):
    // espera a janela "Iniciando a fase" aparecer e sumir antes de procurar o novo
    await p.waitForSelector('.win:has-text("Iniciando a fase")', { timeout: 15000 }).catch(() => {});
    await espera('máquinas subindo', () => p.waitForSelector('.win:has-text("Iniciando a fase")', { timeout: 900000, state: 'detached' }));
    await espera('máquinas subindo', () => p.waitForSelector(`.xp-term[data-node="${no}"] .xterm-rows`, { timeout: 900000, state: 'attached' }));
    await sleep(3000); await ok();
  }

  // ================= abertura =================
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await capa(`<div><h1>SRE Journey</h1><h2>Onboarding e treinamento de plataforma, com as ferramentas de verdade</h2>
    <p>Cada fase sobe máquinas reais (containers, Kubernetes, Prometheus, Argo CD) na máquina de quem joga.</p>
    <p>O jogo não simula nada: ele observa o que você faz e julga pelo resultado.</p>
    <small>demonstração automática · três missões: Linux → Kubernetes → incidente em produção</small></div>`, 6500);
  await capa('', 0);
  await legenda('Liga o computador do jogo…');
  await p.click('.boot-btn');
  await sleep(3500);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.boot-u, .boot-novo', { timeout: 20000 });
  await legenda(`Cada pessoa tem o <b>seu login</b>: progresso, estrelas, carreira e o que já aprendeu ficam salvos.`, 1500);
  if (await p.locator(`.boot-u:has-text("${USUARIO}")`).count()) await p.click(`.boot-u:has-text("${USUARIO}")`);
  else {
    if (!(await p.locator('.boot-novo input').count())) await p.click('.boot-u.novo');
    await p.locator('.boot-novo input').pressSequentially(USUARIO, { delay: 80 });
    await sleep(500);
    await p.click('.boot-novo button[type=submit]');
  }
  await legenda(`O <b>Marcão</b>, o dev sênior, liga para o novato: ele é o mentor durante todas as fases.`);
  await p.click('.ch-atender', { timeout: 30000, force: true }).catch(() => {});
  await sleep(6000);
  await ok();

  // ================= missão 1: Linux =================
  if (MISSOES.includes(1)) {
    await selo('Missão 1 de 3 · <i>Linux</i> · nível iniciante');
    await legenda(`<b>Missão 1 · Linux.</b> Antes do desafio, a aula: conceito, demonstração e o que anotar no caderno.`);
    await abreFase('Texto e pipes', 'node-1');
    await legenda(`O desafio: um <code>acesso.log</code> de verdade, dentro de um Ubuntu de verdade. Quantos erros 500? Quem causou?`, 1500);
    await digita('wc -l logs/acesso.log');
    await legenda(`Erro de novato de propósito: <code>grep -c 500</code> conta qualquer "500", até no tamanho da resposta. O Marcão avisa na hora.`);
    await digita('grep -c 500 logs/acesso.log', 4500);
    await legenda(`Agora certo: só o <b>status</b> 500. E o resultado vai para um arquivo, que o jogo confere.`);
    await digita(`grep -c '" 500 ' logs/acesso.log`);
    await digita(`grep '" 500 ' logs/acesso.log | wc -l > erros.txt`);
    await legenda(`O pipeline clássico de investigação: filtra → corta o IP → conta → ordena.`);
    await digita(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -3`, 3500);
    await digita(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > culpado.txt`, 2000);
    await espera('juiz conferindo', () => esperaConcluir(60));
    await legenda(`Fase concluída: estrelas por concluir, por não pedir dica e pelo tempo. A <b>cola</b> da fase fica à venda.`, 5500);
    await p.screenshot({ path: path.join(SAIDA, 'missao-1.png') });
    await fechaConcluida();
  }

  // ================= missão 2: Kubernetes =================
  if (MISSOES.includes(2)) {
    await selo('Missão 2 de 3 · <i>Kubernetes</i> · nível intermediário');
    await legenda(`<b>Missão 2 · Kubernetes.</b> Um k3s de verdade sobe para esta fase. Alguém aplicou um <code>app.yaml</code> e nada sobe.`);
    await abreFase('Quando uma peça cai', 'estacao');
    await espera('cluster subindo', async () => { for (let k = 0; k < 120; k++) { if (await p.locator('.dim-trilha button:not([disabled]):has-text("sj-k3s")').count()) break; await new Promise((r) => setTimeout(r, 2000)); } });
    await legenda(`Aplica o arquivo do estagiário. Repare no <b>canto do viewport</b>: o kubectl vira um pedido HTTP ao <b>kube-apiserver</b>, que grava no etcd.`);
    await digita('kubectl config use-context sj');
    await digita('kubectl apply -f app.yaml', 4500);
    await legenda(`E o cluster corre atrás sozinho: o controller cria os ReplicaSets e os Pods, o scheduler escolhe o nó. Ninguém clicou em nada.`);
    await digita('kubectl config set-context --current --namespace=loja', 12000);
    await legenda(`Leitura é um <b>GET</b>: a resposta volta e vira cartões no viewport. O STATUS já diz metade: <b>ImagePullBackOff</b> e <b>CrashLoopBackOff</b>.`);
    await digita('kubectl get pods', 5000);
    await legenda(`A api nunca rodou: quem conta o porquê são os <b>eventos</b> (<code>describe</code>), não os logs.`);
    await digita('kubectl describe pod -l app=api | tail -6', 5000);
    await legenda(`O site rodou e morreu: aí sim, os <b>logs</b> contam o que o programa disse antes de cair.`);
    await digita('kubectl logs deploy/site', 5000);
    await legenda(`A correção é no <b>arquivo</b>, não no cluster: a imagem que existe e o comando certo. Depois, <code>apply</code> de novo.`);
    await digita(`sed -i 's#node:0.9#node:0.1#; s#\\[python3, /srv/site/servidor.py\\]#[python3, -m, http.server, "80"]#' app.yaml && grep -n 'image\\|command' app.yaml`, 4000);
    await digita('kubectl apply -f app.yaml', 6000);
    await legenda(`Com <code>-w</code> a conexão fica aberta (watch): cada Pod novo chega sozinho no terminal e no viewport.`);
    await digita('kubectl get pods -w', 0);
    await espera('pods subindo', () => esperaConcluir(180));
    await p.keyboard.press('Control+C');
    await legenda(`Status → describe → logs: quase todo incidente de Kubernetes começa assim.`, 5500);
    await p.screenshot({ path: path.join(SAIDA, 'missao-2.png') });
    await fechaConcluida();
  }

  // ================= missão 3: incidente em prod =================
  if (MISSOES.includes(3)) {
    await selo('Missão 3 de 3 · <i>Produção</i> · plantão');
    await legenda(`<b>Missão 3 · Produção.</b> O prod da empresa: k3s com Argo CD, Gitea, Prometheus, Alertmanager e Grafana. Black Friday, 20h.`);
    await abreFase('Black Friday na Nuvenzinha', 'estacao');
    await espera('prod subindo', async () => { for (let k = 0; k < 600; k++) { const tx = await p.locator('.xp-taskpane').innerText().catch(() => ''); if (/Objetivos/.test(tx)) break; await new Promise((r) => setTimeout(r, 1000)); } });
    await sleep(3000);
    await legenda(`O Léo fez deploy há dois minutos e foi jantar. O commit dele tem três mudanças: uma certa e duas erradas.`);
    await digita('kubectl config use-context nuvenzinha');
    await digita('kubectl -n monitoring port-forward --address 0.0.0.0 svc/alertmanager 9093:9093 >/dev/null &', 3000);
    await digita('kubectl -n gitea port-forward svc/gitea 3000:3000 >/dev/null &', 2500);
    await digita('kubectl -n monitoring port-forward svc/grafana 3001:3000 >/dev/null &', 2500);
    await legenda(`Primeiro: o alerta está mesmo tocando? Pergunta direto para o <b>Alertmanager</b>.`);
    await espera('alerta disparando', () => digita(`until curl -s localhost:9093/api/v2/alerts | grep -q CheckoutComErro; do sleep 5; done; curl -s localhost:9093/api/v2/alerts | grep -o '"alertname":"[A-Za-z]*"' | sort -u`, 0).then(async () => {
      for (let k = 0; k < 150; k++) { const tx = await p.locator(`.xp-term[data-node="${no}"] .xterm-rows`).innerText().catch(() => ''); if (/"alertname":"CheckoutComErro"/.test(tx)) break; await new Promise((r) => setTimeout(r, 2000)); }
    }));
    // o alerta, na tela do Alertmanager, pelo navegador do jogo
    await legenda(`<b>CheckoutComErro</b> tocando. Dá para ver no próprio Alertmanager, pelo navegador do jogo.`);
    await p.dblclick('.icons button.icon:has-text("Navegador")').catch(() => {});
    await sleep(1500);
    const addr = p.locator('.br-addr').last();
    if (await addr.count()) {
      await addr.fill(''); await addr.pressSequentially('estacao:9093', { delay: 60 }); await addr.press('Enter');
      await sleep(7000);
      await p.screenshot({ path: path.join(SAIDA, 'missao-3-alertmanager.png') });
      await p.locator('.win:has(.br-addr) .wbtns button.x').last().click().catch(() => {});
      await sleep(800);
    }
    await legenda(`Nos logs do nginx: os checkouts voltam <b>504</b>. Ele está mandando para a API numa porta errada?`);
    await digita(`kubectl -n loja logs -l app=nginx --since=1m --tail=-1 | grep ' 504 ' | tail -2`, 4000);
    await digita('kubectl -n loja get svc api', 3500);
    await legenda(`Em empresa com GitOps, o <b>git</b> manda no cluster. Quem mudou o quê?`);
    await digita('rm -rf plataforma; git clone -q http://plantao:plantao123@localhost:3000/plantao/plataforma.git && cd plataforma', 5000);
    await digita('git log --oneline -3', 3000);
    await digita('git show HEAD | head -40', 6500);
    await legenda(`Achou: o nginx aponta para a <b>8080</b> (a API ouve na 8000) e o Grafana para um Prometheus na <b>9091</b> (é 9090). As 3 réplicas ficam.`);
    await digita('curl -s localhost:3001/api/datasources/uid/prometheus/health; echo', 3500);
    await digita('kubectl -n monitoring get svc prometheus', 3500);
    await legenda(`Corrige <b>pelo repositório</b>: um <code>kubectl edit</code> seria desfeito pelo Argo CD em segundos.`);
    await digita('git config --global user.name "Plantão Onboarding"; git config --global user.email plantao@nuvenzinha.local', 1500);
    await digita(`sed -i 's/local:8080;/local:8000;/; s/nuvenzinha\\/config: "[0-9]*"/nuvenzinha\\/config: "fix"/' loja/loja.yaml`, 1500);
    await digita(`sed -i 's/svc:9091/svc:9090/; s/nuvenzinha\\/config: "[0-9]*"/nuvenzinha\\/config: "fix"/' monitoring/monitoring.yaml`, 1500);
    await digita('git diff --stat', 3000);
    await digita('git commit -qam "incidente: nginx e Grafana nas portas certas, mantém as 3 réplicas da API" && git push -q', 6000);
    await legenda(`O <b>Argo CD</b> vê o commit, sincroniza o cluster, e agora é esperar o alerta <b>baixar</b> de verdade.`);
    await digita('kubectl -n argocd get application plataforma', 4000);
    await espera('alerta baixando', () => esperaConcluir(600));
    await legenda(`Incidente resolvido: achado no log e no git, corrigido por GitOps, provado pelo alerta. É o dia a dia do plantão.`, 6000);
    await p.screenshot({ path: path.join(SAIDA, 'missao-3.png') });
    await fechaConcluida();
  }

  // ================= fechamento =================
  await selo('');
  await legenda('');
  await capa(`<div><h1>SRE Journey</h1><h2>Do primeiro <code style="font-size:24px">grep</code> ao plantão de produção</h2>
    <p>Linux → redes → Go → containers → Kubernetes → observabilidade → GitOps → produção.</p>
    <p>Trilhas de certificação, mentor no ouvido, progresso por pessoa, roda num notebook de 16 GB.</p>
    <small>github.com/CabriniJr/open-labs · sre-journey</small></div>`, 7000);

  fs.writeFileSync(path.join(SAIDA, 'esperas.json'), JSON.stringify(esperas, null, 2));
  const video = p.video();
  await ctx.close();
  if (video) {
    const bruto = await video.path();
    const destino = path.join(SAIDA, 'showcase-bruto.webm');
    fs.renameSync(bruto, destino);
    console.log('vídeo bruto:', destino);
  }
  console.log('esperas:', esperas.map((e) => `${e.rotulo} ${Math.round(e.fim - e.ini)}s`).join(' · '));
  if (erros.length) console.log('erros da página:', erros.slice(0, 5));
  await b.close();
})().catch(async (e) => {
  console.error('FALHOU', String(e).slice(0, 600));
  await global.__pagina?.screenshot({ path: path.join(SAIDA, 'falhou.png') }).catch(() => {});
  process.exit(1);
});
