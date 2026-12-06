// O editor do Workspace com o gopls: abre o tour/ola.go do Tour 1, confere que
// o gopls ligou, escreve um erro e espera o sublinhado, pede o completar e
// troca para o modo escuro. Capturas em SJ_SAIDA.
//
//   HOME=/tmp/sj-e2e ./bin/sre-journey -addr 127.0.0.1:7778 -tudo-liberado &
//   SJ_URL=http://127.0.0.1:7778/ node e2e/editor.cjs
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const URL = process.env.SJ_URL || 'http://127.0.0.1:7778/';
const USUARIO = process.env.SJ_USUARIO || 'Teste';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 960 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL); await sleep(1500);
  await p.click('.boot-btn'); await sleep(300); await p.keyboard.press('Escape');
  await p.waitForSelector('.boot-u, .boot-novo', { timeout: 15000 }); await sleep(500);
  if (await p.locator(`.boot-u:has-text("${USUARIO}")`).count()) await p.click(`.boot-u:has-text("${USUARIO}")`);
  else { if (!(await p.locator('.boot-novo input').count())) await p.click('.boot-u.novo'); await p.fill('.boot-novo input', USUARIO); await p.click('.boot-novo button[type=submit]'); }
  await p.click('.ch-atender', { timeout: 20000, force: true }); await sleep(2500);
  await p.dblclick('.icons button.icon:has-text("Níveis")'); await sleep(1500);
  await p.locator('.lv-card', { has: p.locator('.lv-t', { hasText: 'tour por Go (1)' }) }).first().locator('.xpbtn').click();
  await p.waitForSelector('.fc-passos li', { timeout: 15000 });
  await p.click('.fc-passos li >> nth=-1'); await sleep(400);
  await p.click('.fc-app .lb-vai');
  await p.waitForSelector('.xp-te:has-text("tour")', { timeout: 120000 }); await sleep(1500);
  await p.click('.xp-te:has-text("tour")'); await sleep(800);
  await p.click('.xp-te:has-text("ola.go")');
  await p.waitForSelector('.xp-lsp.ok', { timeout: 40000 });
  console.log('gopls:', await p.locator('.xp-lsp').innerText());
  // um erro: fmt.Printn não existe
  await p.click('.cm-content'); await p.keyboard.press('Control+End');
  await p.keyboard.type('\nfunc x() { fmt.Printn("a") }\n');
  await p.waitForSelector('.cm-lintRange-error', { timeout: 30000 });
  console.log('diagnóstico: sublinhado de erro apareceu');
  await p.hover('.cm-lintRange-error'); await sleep(1200);
  await p.screenshot({ path: `${SP}/editor-erro.png` });
  // completar: fmt.Pri + Ctrl+Espaço
  await p.keyboard.press('Control+End'); await p.keyboard.type('func y() { fmt.Pri');
  await p.keyboard.press('Control+Space');
  await p.waitForSelector('.cm-tooltip-autocomplete', { timeout: 20000 });
  console.log('completar:', (await p.locator('.cm-tooltip-autocomplete li').allInnerTexts()).slice(0, 4).join(' | '));
  await p.screenshot({ path: `${SP}/editor-completar.png` });
  await p.keyboard.press('Escape');
  await p.click('.xp-tema'); await sleep(800);
  await p.screenshot({ path: `${SP}/editor-escuro.png` });
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.log('FALHOU', String(e).slice(0, 400)); process.exit(1); });
