// Joga uma trilha de certificação inteira pela UI: app 🎓 Certificações →
// aula em par → desafios → prova (sem dica, no tempo) → confere o diploma.
// Uso igual ao campanha.cjs (engine de teste com -tudo-liberado, porta e HOME separados):
//   SJ_URL=http://127.0.0.1:7778/ SJ_SAIDA=/tmp/x SJ_TRILHA=LPP-1|OTP-1 node e2e/certificacoes.cjs
// Cada comando é [máquina, linha]: o e2e troca de aba no terminal antes de digitar.
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.env.SJ_URL || 'http://127.0.0.1:7778/';
const USUARIO = process.env.SJ_USUARIO || 'Cert';
const TRILHA = process.env.SJ_TRILHA || 'LPP-1';

const PG = (n) => `pgrep -f '^python3 /opt/servicos/app.py ${n}'`;
const DONO = "$(ss -ltnp | grep ':8080 ' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)";
const fantasma = [
  ['node-1', 'tail -1 /var/log/vitrine.log; ss -ltnp | grep 8080'],
  ['node-1', `P=${DONO}; ls -l /proc/$P/exe; grep PPid /proc/$P/status`],
  ['node-1', 'kill $(grep PPid /proc/$P/status | cut -f2); kill $P; sleep 3; ss -ltnp | grep 8080 || echo porta livre'],
  ['node-1', 'vitrine'],
];
const n1 = (cmds) => cmds.map((c) => ['node-1', c]);
const LPP = [
  ['aula', n1(['echo $$', "grep -E '^(Name|State|PPid)' /proc/$$/status", 'ls -l /proc/$$/fd', 'exec 3>/tmp/rascunho.log', 'head -c 5M /dev/zero >&3',
    'rm /tmp/rascunho.log', 'ls -l /proc/$$/fd', "stat -L -c '%s bytes' /proc/$$/fd/3", ": > /proc/$$/fd/3", 'sleep 600 &', 'kill -STOP %1', 'grep State /proc/$!/status', 'kill -CONT %1'])],
  ['desafio', n1(['du -sh /var/log', "find /proc/[0-9]*/fd -lname '*(deleted)' 2>/dev/null", `P=$(${PG('pagamentos')}); echo $P`, "stat -L -c '%s bytes' /proc/$P/fd/3", ': > /proc/$P/fd/3'])],
  ['fantasma', fantasma],
  ['prova', [...n1(['ps -o pid,stat,cmd -C python3', `kill -CONT $(${PG('estoque')})`, "find /proc/[0-9]*/fd -lname '*(deleted)' 2>/dev/null", `: > /proc/$(${PG('relatorios')})/fd/3`]), ...fantasma]],
];

const CONF = '/etc/otelcol/config.yaml';
const TAR = '/var/cache/sj/otelcol-contrib_0.166.0_linux_amd64.tar.gz';
const aplica = ['coletor', `otelcol-contrib validate --config ${CONF} && coletor restart`];
// uma config inteira digitada no terminal, por heredoc
const escreve = (linhas) => ['coletor', `cat > ${CONF} <<'FIM'\n${linhas.join('\n')}\nFIM`];
const base = (endpoint) => ['receivers:', '  otlp:', '    protocols:', '      http:', `        endpoint: ${endpoint}`];
const JURIDICO = [...base('0.0.0.0:4318'),
  'processors:', '  memory_limiter:', '    check_interval: 1s', '    limit_mib: 200',
  '  filter/saude:', '    error_mode: ignore', '    traces:', '      span:', `        - 'attributes["http.route"] == "/saude"'`,
  '  filter/debug:', '    error_mode: ignore', '    logs:', '      log_record:', "        - 'severity_number < SEVERITY_NUMBER_INFO'",
  '  attributes/pii:', '    actions:', '      - key: cliente.cpf', '        action: delete',
  '  transform/mascara:', '    error_mode: ignore', '    trace_statements:', '      - context: span', '        statements:',
  `          - replace_pattern(attributes["url.full"], "token=[^&]+", "token=***")`,
  '    log_statements:', '      - context: log', '        statements:', `          - replace_pattern(body, "cpf=[0-9.\\\\-]+", "cpf=***")`,
  '  batch:', '    timeout: 1s',
  'exporters:', '  file/traces:', '    path: /var/log/otel/traces.json', '  file/logs:', '    path: /var/log/otel/logs.json', '  prometheus:', '    endpoint: 0.0.0.0:8889',
  'service:', '  pipelines:',
  '    traces: { receivers: [otlp], processors: [memory_limiter, filter/saude, attributes/pii, transform/mascara, batch], exporters: [file/traces] }',
  '    logs: { receivers: [otlp], processors: [memory_limiter, filter/debug, transform/mascara, batch], exporters: [file/logs] }',
  '    metrics: { receivers: [otlp], processors: [memory_limiter, batch], exporters: [prometheus] }'];
const PROVA = [...base('0.0.0.0:4318'),
  'processors:', '  attributes/pii:', '    actions:', '      - key: cliente.cpf', '        action: delete',
  '  transform/mascara:', '    error_mode: ignore', '    log_statements:', '      - context: log', '        statements:', `          - replace_pattern(body, "cpf=[0-9.\\\\-]+", "cpf=***")`,
  '  batch:', '    timeout: 1s',
  'exporters:', '  file/traces:', '    path: /var/log/otel/traces.json', '  file/logs:', '    path: /var/log/otel/logs.json', '  prometheus:', '    endpoint: 0.0.0.0:8889',
  'service:', '  pipelines:',
  '    traces: { receivers: [otlp], processors: [attributes/pii, batch], exporters: [file/traces] }',
  '    logs: { receivers: [otlp], processors: [transform/mascara, batch], exporters: [file/logs] }',
  '    metrics: { receivers: [otlp], processors: [batch], exporters: [prometheus] }'];
const OTP = [
  ['aula', [
    ['coletor', `echo "$(cat otelcol-contrib_0.166.0_linux_amd64.tar.gz.sha256)  ${TAR}" | sha256sum -c`],
    ['coletor', `tar xzf ${TAR} -C /usr/local/bin otelcol-contrib`],
    ['coletor', `otelcol-contrib validate --config ${CONF}`],
    ['coletor', `sed -i 's/localhost:4318/0.0.0.0:4318/' ${CONF}`],
    ['coletor', `sed -i 's/exporters: \\[debug\\]/exporters: [debug, file]/' ${CONF}`],
    ['coletor', `otelcol-contrib validate --config ${CONF} && coletor start; ss -ltnp | grep 4318`],
    ['loja', "curl -X POST http://coletor:4318/v1/traces -H 'Content-Type: application/json' -d @span.json"],
    ['loja', "sed -i 's#localhost:4318#coletor:4318#' /etc/loja/otel.env && loja restart"],
  ]],
  ['tudo-verde', [
    ['loja', "curl -s -X POST http://coletor:4318/v1/traces -H 'Content-Type: application/json' -d @span.json; loja status; tail -1 /var/log/emissor.log"],
    ['coletor', 'ss -ltnp | grep otelcol'],
    ['coletor', `sed -i '0,/http:/s//http:\\n        endpoint: 0.0.0.0:4318/' ${CONF}`],
    ['coletor', `sed -i 's/exporters: \\[debug\\]/exporters: [debug, file]/' ${CONF}`],
    aplica,
    ['loja', "sed -i 's#coletor:4317#coletor:4318#; s#^OTEL_SERVICE_NAME=$#OTEL_SERVICE_NAME=checkout#' /etc/loja/otel.env && loja restart"],
  ]],
  ['juridico', [escreve(JURIDICO), aplica, ['coletor', 'sleep 3; tail -n 3 /var/log/otel/traces.json | grep -c cliente.cpf']]],
  ['prova', [
    ['coletor', 'coletor status; tail -2 /var/log/otel/coletor.log'],
    escreve(PROVA),
    aplica,
    ['loja', "sed -i 's/^LOJA_SINAIS=.*/LOJA_SINAIS=traces,metrics,logs/' /etc/loja/otel.env && loja restart"],
    ['loja', 'sleep 3; curl -s http://coletor:8889/metrics | grep pedidos_total'],
  ]],
];
const PASSOS = TRILHA === 'OTP-1' ? OTP : LPP;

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
  const card = () => p.locator(`.ct-card:has(.ct-sigla:text-is("${TRILHA}"))`);
  for (const [i, [papel, cmds]] of PASSOS.entries()) {
    const t0 = Date.now();
    await ok();
    await p.dblclick('.icons button.icon:has-text("Certificações")'); await sleep(1500);
    if (i === 0) await p.screenshot({ path: `${SP}/cert-0-app.png` });
    await card().locator('.ct-passos li').nth(i).locator('button.linkbtn').click();
    await p.waitForSelector('.fc-passos li', { timeout: 15000 });
    await p.click('.fc-passos li >> nth=-1'); await sleep(500);
    await p.screenshot({ path: `${SP}/cert-${i + 1}-aula.png` });
    await p.click('button:has-text("Começar a aula em par"), button:has-text("Começar o desafio"), button:has-text("Começar a prova")');
    const primeira = cmds[0][0];
    await p.waitForSelector(`.xp-term[data-node="${primeira}"] .xterm-rows`, { timeout: 600000, state: 'attached' });
    await sleep(4000);
    let feito = false;
    const concluiu = async () => (feito = feito || (await p.locator('.win:has-text("Fase concluída")').count()) > 0);
    for (const [no, c] of cmds) {
      if (await concluiu()) break;
      await ok();
      await p.click(`.xp-tab:has-text("${no}")`).catch(() => {}); await sleep(300);
      await p.click(`.xp-term[data-node="${no}"]`); await p.keyboard.type(c + '\n', { delay: 4 });
      await sleep(c.includes('tar xzf') ? 9000 : 3000);
      const bal = await p.locator('.bd-bubble .bd-text').innerText().catch(() => '');
      if (bal && falas.at(-1) !== bal) falas.push(`[${papel}] ${c.slice(0, 40)} → ${bal.replace(/\s+/g, ' ').slice(0, 150)}`);
    }
    for (let k = 0; k < 90 && !(await concluiu()); k++) await sleep(1000);
    console.log(`${papel}: ${feito ? 'CONCLUÍDA' : 'NÃO CONCLUIU'} em ${Math.round((Date.now() - t0) / 1000)} s`);
    await p.screenshot({ path: `${SP}/cert-${i + 1}-fim.png` });
    if (!feito) { const pend = await p.locator('.xp-taskpane').innerText().catch(() => ''); console.log('  painel:', pend.replace(/\s+/g, ' ').slice(0, 500)); break; }
    const prox = await p.locator('.win.dialog button.primary').innerText().catch(() => '—'); console.log('  botão próxima:', prox);
    await sleep(4000); const bal2 = await p.locator('.bd-bubble .bd-text').innerText().catch(() => ''); if (bal2) falas.push(`[${papel} fim] ${bal2.replace(/\s+/g, ' ').slice(0, 150)}`);
    await ok(); await sleep(1500);
  }
  await ok(); await p.dblclick('.icons button.icon:has-text("Certificações")'); await sleep(2000);
  console.log('diploma:', (await card().locator('.ct-diploma').count()) ? 'SIM' : 'NÃO', '· aura', await p.locator('.ct-aura b').innerText().catch(() => '?'));
  await p.screenshot({ path: `${SP}/cert-9-diploma.png` });
  console.log('--- falas do Marcão:'); for (const f of falas) console.log(f);
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.log('FALHOU', String(e).slice(0, 500)); process.exit(1); });
