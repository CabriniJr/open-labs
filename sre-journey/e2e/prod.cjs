// Joga as fases do prod da Nuvenzinha pela UI: abre a fase pela API (como o
// botão Jogar) e digita os comandos no terminal, esperando cada passo fechar.
// Uso igual ao campanha.cjs (engine de teste com -tudo-liberado, porta e HOME separados):
//   SJ_URL=http://127.0.0.1:7778/ SJ_SAIDA=/tmp/x SJ_FASE=prod-01-logs node e2e/prod.cjs
// O prod é persistente: a primeira vez que ele nasce leva uns 2 minutos.
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.env.SJ_URL || 'http://127.0.0.1:7778/';
const USUARIO = process.env.SJ_USUARIO || 'Teste';
const FASE = process.env.SJ_FASE || 'prod-01-logs';

const est = (cmds) => cmds.map((c) => ['estacao', c]);
const ROTEIROS = {
  'prod-01-logs': ['aula', est([
    'kubectl config use-context nuvenzinha',
    'kubectl config set-context --current --namespace=loja',
    'kubectl logs deploy/nginx --tail=10',
    'kubectl logs -l app=nginx --since=1m --tail=-1 | head',
    "kubectl logs -l app=nginx --since=1m --tail=-1 | grep -c 404",          // armadilha: sem espaço
    "kubectl logs -l app=nginx --since=1m --tail=-1 | grep -c ' 404 '",
    "kubectl logs -l app=nginx --since=5m --tail=-1 | grep ' 404 ' | awk '{print $6}' | sort | uniq -c | sort -rn > bots.txt",
    "timeout 5 kubectl logs -f -l app=nginx --tail=0 | grep ' 404 '",
  ])],
};

(async () => {
  const [papel, cmds] = ROTEIROS[FASE];
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const falas = [];
  await p.goto(URL); await sleep(1500);
  await p.click('.boot-btn'); await sleep(300); await p.keyboard.press('Escape');
  await p.waitForSelector('.boot-u, .boot-novo', { timeout: 15000 }); await sleep(500);
  if (await p.locator(`.boot-u:has-text("${USUARIO}")`).count()) await p.click(`.boot-u:has-text("${USUARIO}")`);
  else { if (!(await p.locator('.boot-novo input').count())) await p.click('.boot-u.novo'); await p.fill('.boot-novo input', USUARIO); await p.click('.boot-novo button[type=submit]'); }
  await p.click('.ch-atender', { timeout: 20000, force: true }).catch(() => {}); await sleep(2500);
  const ok = async () => { while (await p.locator('.win.dialog button:has-text("OK")').count()) { await p.click('.win.dialog button:has-text("OK")'); await sleep(300); } };
  await ok();
  const t0 = Date.now();
  // como um jogador: Níveis → o cartão da fase → Faculdade → começar
  const titulo = await p.evaluate(async (id) => (await (await fetch('/api/levels')).json()).find((l) => l.id === id).titulo, FASE);
  if (!(await p.locator('.lv-card').count())) { await p.dblclick('.icons button.icon:has-text("Níveis")'); await sleep(1500); }
  await p.locator(`.lv-card:has(.lv-t:text-is("${titulo}")) .lv-pe button`).click();
  await p.waitForSelector('.fc-passos li', { timeout: 15000 });
  await p.click('.fc-passos li >> nth=-1'); await sleep(500);
  await p.screenshot({ path: `${SP}/prod-0-aula.png` });
  await p.click('button:has-text("Começar a aula em par"), button:has-text("Começar o desafio")');
  await p.waitForSelector('.xp-term[data-node="estacao"] .xterm-rows', { timeout: 600000, state: 'attached' });
  // espera a estação ganhar o kubeconfig (o prod pode estar nascendo)
  for (let k = 0; k < 300; k++) { const tx = await p.locator('.xp-taskpane').innerText().catch(() => ''); if (/Passos \(\d+\//.test(tx)) break; await sleep(1000); }
  await sleep(4000);
  console.log(`fase de pé em ${Math.round((Date.now() - t0) / 1000)} s`);
  await p.screenshot({ path: `${SP}/prod-0-inicio.png` });
  let feito = false;
  const concluiu = async () => (feito = feito || (await p.locator('.win:has-text("Fase concluída")').count()) > 0);
  const passo = async () => ((await p.locator('.xp-taskpane').innerText().catch(() => '')).match(/Passos \((\d+)\//) || [])[1];
  for (const [no, c] of cmds) {
    if (await concluiu()) break;
    await ok();
    await p.click(`.xp-tab:has-text("${no}")`).catch(() => {}); await sleep(300);
    const antes = await passo();
    await p.click(`.xp-term[data-node="${no}"]`); await p.keyboard.type(c + '\n', { delay: 4 });
    await sleep(c.includes('timeout 5') ? 8000 : 3000);
    const espera = async () => { for (let k = 0; k < 15 && (await passo()) === antes && !(await concluiu()); k++) await sleep(1000); };
    if (papel === 'aula' && antes !== undefined && !c.includes('grep -c 404')) {
      await espera();
      if ((await passo()) === antes && !(await concluiu())) { await p.keyboard.type(c + '\n', { delay: 4 }); await sleep(3000); await espera(); }
    }
    const bal = await p.locator('.bd-bubble .bd-text').innerText().catch(() => '');
    if (bal && falas.at(-1) !== bal) falas.push(`${c.slice(0, 50)} → ${bal.replace(/\s+/g, ' ').slice(0, 160)}`);
  }
  for (let k = 0; k < 60 && !(await concluiu()); k++) await sleep(1000);
  console.log(`${FASE}: ${feito ? 'CONCLUÍDA' : 'NÃO CONCLUIU'} em ${Math.round((Date.now() - t0) / 1000)} s`);
  await p.screenshot({ path: `${SP}/prod-1-fim.png` });
  if (!feito) console.log('  painel:', (await p.locator('.xp-taskpane').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600));
  await sleep(3000); const bal2 = await p.locator('.bd-bubble .bd-text').innerText().catch(() => ''); if (bal2) falas.push(`[fim] ${bal2.replace(/\s+/g, ' ').slice(0, 160)}`);
  console.log('--- falas do Marcão:'); for (const f of falas) console.log(f);
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.log('FALHOU', String(e).slice(0, 500)); process.exit(1); });
