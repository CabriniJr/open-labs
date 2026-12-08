// Joga um plantão relâmpago pela UI: a revisão de linux-processos está
// vencida no save → app 🚨 Plantão → atender → digitar a solução no terminal
// → "+XP" → o Progresso mostra o XP novo e a caixa da habilidade subiu.
// Uso (engine de teste com semente fixa, porta e HOME separados):
//   HOME=/tmp/sj-plt ./bin/sre-journey -addr 127.0.0.1:7779 -plantao-semente 1 &
//   SJ_URL=http://127.0.0.1:7779/ SJ_HOME=/tmp/sj-plt SJ_SAIDA=/tmp/x node e2e/plantao.cjs
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const URL = process.env.SJ_URL || 'http://127.0.0.1:7779/';
const HOME = process.env.SJ_HOME || '/tmp/sj-plt';
const USUARIO = 'Plantao';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (p, o) => fetch(new globalThis.URL(p, URL), o).then((r) => r.json());
const falha = (m) => { console.log('FALHOU', m); process.exit(1); };

(async () => {
  // 1. o save: XP no capítulo iFomi e linux-processos praticada, vencida
  await fetch(new globalThis.URL('/api/usuarios', URL), { method: 'POST', body: JSON.stringify({ nome: USUARIO }) }).catch(() => {});
  const u = (await api('/api/usuarios')).usuarios.find((x) => x.nome === USUARIO);
  if (!u) falha('não criou o usuário');
  const dir = path.join(HOME, '.sre-journey', 'usuarios', u.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'habilidades.json'), JSON.stringify({
    xp: 1300, hab: { 'linux-processos': { estagio: 2, caixa: 1, proxima: '2026-01-01T00:00:00Z', erros: 0 } }, pago: {}, chefoes: {}, certs: {},
  }));

  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 950 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL); await sleep(1500);
  await p.click('.boot-btn'); await sleep(300); await p.keyboard.press('Escape');
  await p.waitForSelector('.boot-u', { timeout: 15000 }); await sleep(500);
  await p.click(`.boot-u:has-text("${USUARIO}")`);
  await p.click('.ch-atender', { timeout: 20000, force: true }).catch(() => {}); await sleep(2500);
  const ok = async () => { while (await p.locator('.win.dialog button:has-text("OK")').count()) { await p.click('.win.dialog button:has-text("OK")'); await sleep(300); } };
  await ok();

  // 2. o app mostra a revisão vencendo e o selo no ícone
  const selo = await p.locator('.icons button.icon:has-text("Plantão") .selo').innerText().catch(() => '');
  await p.dblclick('.icons button.icon:has-text("Plantão")'); await sleep(1500);
  const txt = await p.locator('.plt').innerText();
  console.log('selo:', selo || '—', '· app:', txt.replace(/\s+/g, ' ').slice(0, 120));
  if (!/1 revisão vencendo/.test(txt)) falha('o app não mostra "1 revisão vencendo"');
  await p.screenshot({ path: `${SP}/plantao-1-app.png` });

  // 3. atende: o terminal sobe com o alerta
  const xp0 = (await api('/api/progresso')).xp;
  await p.click('.plt-bt');
  await p.waitForSelector('.xp-term[data-node="node-1"] .xterm-rows', { timeout: 180000, state: 'attached' });
  await sleep(4000);
  const info = await api('/api/plantao');
  if (!info.solucao) falha('sem solução no /api/plantao (a engine está com -plantao-semente?)');
  await p.screenshot({ path: `${SP}/plantao-2-terminal.png` });

  // 4. digita a solução
  for (const [no, cmds] of Object.entries(info.solucao)) {
    await p.click(`.xp-tab:has-text("${no}")`).catch(() => {});
    for (const c of cmds) {
      await p.click(`.xp-term[data-node="${no}"]`);
      await p.keyboard.type(c.trimEnd() + '\n', { delay: 4 }); await sleep(2500);
    }
  }

  // 5. resolvido: "+XP" na tela e XP a mais na engine
  let voou = '';
  for (let k = 0; k < 60 && !voou; k++) { voou = await p.locator('.xp-voa span').first().innerText().catch(() => ''); if (!voou) await sleep(1000); }
  const prog = await api('/api/progresso');
  console.log('+XP na tela:', voou || '—', '· XP', xp0, '→', prog.xp);
  await p.screenshot({ path: `${SP}/plantao-3-resolvido.png` });
  if (prog.xp <= xp0) falha('o plantão não pagou XP');
  const h = prog.hab.find((x) => x.id === 'linux-processos');
  console.log('linux-processos:', JSON.stringify(h));
  if (!h || h.caixa < 2) falha('a caixa de linux-processos não subiu');

  // 6. o Progresso
  await ok(); await sleep(500);
  await p.click('.start'); await sleep(500);
  await p.click('.menu :text("Progresso")'); await sleep(2000);
  await p.screenshot({ path: `${SP}/plantao-4-progresso.png` });
  console.log('progresso:', (await p.locator('.pg-topo').innerText().catch(() => '')).replace(/\s+/g, ' '));
  console.log('errors', errs);
  await b.close();
  if (errs.length) process.exit(1);
  console.log('OK');
})().catch((e) => falha(String(e).slice(0, 500)));
