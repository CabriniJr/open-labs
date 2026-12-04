// Joga a trilha da LPP-1 pela UI: app 🎓 Certificações → aula em par →
// desafio → prova (sem dica, no tempo) → confere o diploma.
// Uso igual ao campanha.cjs (engine de teste com -tudo-liberado, porta e HOME separados):
//   SJ_URL=http://127.0.0.1:7778/ SJ_SAIDA=/tmp/x node e2e/certificacoes.cjs
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.env.SJ_URL || 'http://127.0.0.1:7778/';
const USUARIO = process.env.SJ_USUARIO || 'Cert';
const PG = (n) => `pgrep -f '^python3 /opt/servicos/app.py ${n}'`;
const PASSOS = [
  ['aula', ['echo $$', "grep -E '^(Name|State|PPid)' /proc/$$/status", 'ls -l /proc/$$/fd', 'exec 3>/tmp/rascunho.log', 'head -c 5M /dev/zero >&3',
    'rm /tmp/rascunho.log', 'ls -l /proc/$$/fd', "stat -L -c '%s bytes' /proc/$$/fd/3", ": > /proc/$$/fd/3", 'sleep 600 &', 'kill -STOP %1', 'grep State /proc/$!/status', 'kill -CONT %1']],
  ['desafio', ['du -sh /var/log', "find /proc/[0-9]*/fd -lname '*(deleted)' 2>/dev/null", `P=$(${PG('pagamentos')}); echo $P`, "stat -L -c '%s bytes' /proc/$P/fd/3", ': > /proc/$P/fd/3']],
  ['prova', ['ps -o pid,stat,cmd -C python3', `kill -CONT $(${PG('estoque')})`, "find /proc/[0-9]*/fd -lname '*(deleted)' 2>/dev/null", `: > /proc/$(${PG('relatorios')})/fd/3`]],
];
(async () => {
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
  for (const [i, [papel, cmds]] of PASSOS.entries()) {
    const t0 = Date.now();
    await ok();
    await p.dblclick('.icons button.icon:has-text("Certificações")'); await sleep(1500);
    if (i === 0) await p.screenshot({ path: `${SP}/cert-0-app.png` });
    await p.locator('.ct-passos li').nth(i).locator('button.linkbtn').click();
    await p.waitForSelector('.fc-passos li', { timeout: 15000 });
    await p.click('.fc-passos li >> nth=-1'); await sleep(500);
    await p.screenshot({ path: `${SP}/cert-${i + 1}-aula.png` });
    await p.click('button:has-text("Começar a aula em par"), button:has-text("Começar o desafio"), button:has-text("Começar a prova")');
    await p.waitForSelector('.xp-term[data-node="node-1"] .xterm-rows', { timeout: 120000, state: 'attached' });
    await sleep(4000);
    for (const c of cmds) {
      await ok(); await p.click('.xp-term[data-node="node-1"]'); await p.keyboard.type(c + '\n', { delay: 6 }); await sleep(2600);
      const bal = await p.locator('.bd-bubble .bd-text').innerText().catch(() => '');
      if (bal && falas.at(-1) !== bal) falas.push(`[${papel}] ${c.slice(0, 40)} → ${bal.replace(/\s+/g, ' ').slice(0, 150)}`);
    }
    let feito = false;
    for (let k = 0; k < 60 && !feito; k++) { feito = (await p.locator('.win:has-text("Fase concluída")').count()) > 0; if (!feito) await sleep(1000); }
    console.log(`${papel}: ${feito ? 'CONCLUÍDA' : 'NÃO CONCLUIU'} em ${Math.round((Date.now() - t0) / 1000)} s`);
    await p.screenshot({ path: `${SP}/cert-${i + 1}-fim.png` });
    if (!feito) { const pend = await p.locator('.xp-taskpane').innerText().catch(() => ''); console.log('  painel:', pend.replace(/\s+/g, ' ').slice(0, 400)); break; }
    const prox = await p.locator(".win.dialog button.primary").innerText().catch(() => "—"); console.log("  botão próxima:", prox);
    await sleep(4000); const bal2 = await p.locator(".bd-bubble .bd-text").innerText().catch(() => ""); if (bal2) falas.push(`[${papel} fim] ${bal2.replace(/\s+/g, " ").slice(0, 150)}`);
    await ok(); await sleep(1500);
  }
  await ok(); await p.dblclick('.icons button.icon:has-text("Certificações")'); await sleep(2000);
  console.log('diploma:', (await p.locator('.ct-diploma').count()) ? 'SIM' : 'NÃO', '· aura', await p.locator('.ct-aura b').innerText().catch(() => '?'));
  await p.screenshot({ path: `${SP}/cert-9-diploma.png` });
  console.log('--- falas do Marcão:'); for (const f of falas) console.log(f);
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.log('FALHOU', String(e).slice(0, 500)); process.exit(1); });
