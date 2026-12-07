// Joga as fases do celular pela UI em pé (?celular=1), como uma pessoa:
// Níveis → o Livro do nível → última página → Começar → digita no monitor
// (trocando de aba quando a fase tem duas máquinas) → espera o "Fase
// concluída". Os arquivos de Go vão por base64 numa linha (o jogador usaria
// o nano: o nano em si já é jogado na fase dele).
//
// Uso, com o app aberto no celular e o motor dele pelo cabo:
//   adb forward tcp:7780 tcp:7778
//   SJ_URL=http://127.0.0.1:7780/ SJ_USUARIO=Teste SJ_SAIDA=/tmp/x node e2e/celular.cjs [primeira] [última]
const { chromium } = require('playwright');
const SP = process.env.SJ_SAIDA || __dirname;
const URL = (process.env.SJ_URL || 'http://127.0.0.1:7780/') + '?celular=1';
const USUARIO = process.env.SJ_USUARIO || 'Teste';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (s) => Buffer.from(s).toString('base64');
const grava = (caminho, conteudo) => `echo ${b64(conteudo)} | base64 -d > ${caminho}`;
const SITE = `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n)\n\nfunc pagina(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintln(w, "<h1>cooperativa</h1>")\n}\n\nfunc main() {\n\tlog.Println("servidor da cooperativa subindo na :8080")\n\thttp.HandleFunc("/", pagina)\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`;
const ola = (corpo, imp = '"fmt"') => grava('/root/tour/ola.go', `package main\n\nimport (\n\t${imp}\n)\n\n${corpo}\n`);
const rotas = (inicio, extra = '', rs = '') => grava('/root/tour/rotas.go', `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n)\n\nfunc inicio(w http.ResponseWriter, r *http.Request) {\n${inicio}\n}\n${extra}\nfunc main() {\n\thttp.HandleFunc("/", inicio)\n${rs}\tlog.Println("subindo na :8080")\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`);
const saude = '\nfunc saude(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintln(w, "ok")\n}\n';
const nf = '\tif r.URL.Path != "/" {\n\t\thttp.NotFound(w, r)\n\t\treturn\n\t}\n\tfmt.Fprintln(w, "você pediu", r.URL.Path)';
const olaQ = saude + '\nfunc ola(w http.ResponseWriter, r *http.Request) {\n\tnome := r.URL.Query().Get("nome")\n\tfmt.Fprintln(w, "olá,", nome)\n}\n';

const FASES = [
  ['Olá, máquina', async (t) => { await t('hostnme'); await t('hostname'); await t('whoami'); await t('pwd'); await t('ls --help | head -3'); }],
  ['Arquivos e pastas', async (t) => { await t('ls -a'); await t('cat etc/os-release'); await t('cat /etc/os-release'); await t('mkdir -p projetos'); await t('touch projetos/notas.txt'); await t('echo "Aluno de Teste" >> projetos/notas.txt'); await t('cat notas.txt'); await t('cd projetos && cat notas.txt'); }],
  ['Editar no terminal', async (t, { k, p }) => {
    const salva = async () => { await k('Control+o'); await sleep(500); await k('Enter'); };
    await t('nano loja.conf', 3000); await k('End', 'Backspace', 'Backspace'); await p.keyboard.type('8080'); await salva(); await k('Control+x'); await sleep(1500);
    await t('nano loja.conf', 3000); await k('End', 'Enter'); await p.keyboard.type('log=/var/log/loja'); await salva(); await k('Control+x'); await sleep(1500);
    await t('cat loja.conf');
    await t('nano tarefas.txt', 3000); await p.keyboard.type('lavar a caneca\nestudar nano\npedir aumento'); await salva(); await k('Control+x'); await sleep(1500);
    await t('nano servicos.conf', 3000); await k('F6'); await p.keyboard.type('timeout=5'); await k('Enter', 'End', 'Backspace'); await p.keyboard.type('30'); await salva(); await sleep(1500);
    await k('F6'); await p.keyboard.type('debug'); await k('Enter', 'Control+k'); await salva(); await k('Control+x'); await sleep(2500);
  }],
  ['Processos', async (t) => { await t('ps aux'); await t('sleep 300 &'); await t('jobs'); await t('kill %1', 4000); }],
  ['tour por Go (1)', async (t) => {
    await t('cd ~/tour && go run ola.go', 8000);
    await t(ola('func main() {\n\tfmt.Println("bom dia, cooperativa")\n}')); await t('go run ola.go', 6000);
    await t(ola('func main() {\n\tnome := "Ana"\n\tfmt.Println("olá,", nome)\n}')); await t('go run ola.go', 6000);
    await t(ola('func saudacao(nome string) string {\n\treturn "olá, " + nome\n}\n\nfunc main() {\n\tnome := "Ana"\n\tfmt.Println(saudacao(nome))\n}')); await t('go run ola.go', 6000);
    await t(ola('func saudacao(nome string) string {\n\treturn "olá, " + nome\n}\n\nfunc main() {\n\tnome := "Ana"\n\tfmt.Fprintln(os.Stdout, saudacao(nome))\n}', '"fmt"\n\t"os"')); await t('go run ola.go', 6000);
    await t('go build -o ola ola.go && ./ola', 8000);
  }],
  ['tour por Go (2)', async (t) => {
    await t('cd ~/tour && go run relogio.go', 9000); await t('\x03', 1500);
    await t('go build -o relogio relogio.go && ./relogio > relogio.log &', 8000); await t('jobs'); await t('tail -3 relogio.log'); await t('kill %1', 3000);
    await t('go build -o web web.go && ./web &', 12000); await t('curl -i localhost:8080'); await t('go doc net/http.HandleFunc', 6000);
    await t(grava('/root/tour/web.go', `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n)\n\nfunc oi(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintln(w, "oi")\n}\n\nfunc main() {\n\thttp.HandleFunc("/", oi)\n\tlog.Println("subindo na :8080")\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`));
    await t('jobs'); await t('kill %%', 5000); await t('go build -o web web.go && ./web &', 12000); await t('curl localhost:8080'); await t('./web', 6000);
  }],
  ['tour por Go (3)', async (t) => {
    await t(rotas('\tfmt.Fprintln(w, "você pediu", r.URL.Path)'));
    await t('cd ~/tour'); await t('go build -o rotas rotas.go && ./rotas &', 14000); await t('curl localhost:8080/qualquer/coisa', 3000);
    await t(rotas('\tfmt.Fprintln(w, "você pediu", r.URL.Path)', saude, '\thttp.HandleFunc("/saude", saude)\n'), 3000);
    await t(rotas(nf, saude, '\thttp.HandleFunc("/saude", saude)\n'), 3000);
    await t('kill %%', 3000); await t('go build -o rotas rotas.go && ./rotas &', 14000);
    await t('curl -i localhost:8080/saude'); await t('curl -i localhost:8080/nada', 3000);
    await t(rotas(nf, olaQ, '\thttp.HandleFunc("/saude", saude)\n\thttp.HandleFunc("/ola", ola)\n'), 3000);
    await t('kill %%', 3000); await t('go build -o rotas rotas.go && ./rotas &', 14000); await t("curl 'localhost:8080/ola?nome=Ana'", 4000);
  }],
  ['primeiro servidor', async (t) => { await t('go doc ListenAndServe', 8000); await t('go doc net/http.ListenAndServe', 8000); await t('cd ~/site && go run main.go', 15000); await t('\x03'); await t(grava('/root/site/main.go', SITE), 2500); await t('go run main.go &', 15000); await t('ss -ltnp'); await t('curl localhost:8080', 3000); }],
  ['Texto e pipes', async (t) => { await t('wc -l logs/acesso.log'); await t('grep -c 500 logs/acesso.log'); await t(`grep -c '" 500 ' logs/acesso.log`); await t(`grep '" 500 ' logs/acesso.log | wc -l > erros.txt`); await t(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -3`); await t(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > culpado.txt`, 4000); }],
  ['Variáveis de ambiente', async (t) => { await t('env | head -5'); await t('echo $PATH'); await t('python3 vitrine.py'); await t('export LOJA_NOME=Cooperativa'); await t('export LOJA_COR=verde'); await t('python3 vitrine.py', 2500); await t('LOJA_COR=vermelho python3 vitrine.py', 4000); }],
  ['Memória, CPU e disco', async (t) => { await t('free -m'); await t('ps aux --sort=-%cpu | head -3'); await t('kill $(pgrep -f ^minerador)', 2500); await t('df -h /'); await t('du -sh dados/*'); await t('rm dados/tmp/core.dump', 4000); }],
  ['Cliente e servidor', async (t, { aba, p }) => {
    await t('cd ~/site && go run main.go &', 15000); await aba('node-2'); await t('curl localhost:8080'); await t('curl http://node-1:8080/'); await t('curl -i http://node-1:8080/'); await t('curl http://node-1:9090/', 3000);
    await aba('navegador'); await p.fill('.cel-nav-barra input', 'node-1:8080'); await p.click('.cel-nav-barra button'); await sleep(3000);
  }],
  ['Quando o serviço não sobe', async (t) => { await t('cd loja'); await t('./iniciar.sh'); await t('chmod +x iniciar.sh'); await t('./iniciar.sh', 2500); await t('tail -4 loja.log'); await t('export LOJA_MODO=prod'); await t('./iniciar.sh', 2500); await t('ss -ltnp'); await t('kill $(pgrep -f ^loja-velha)', 2000); await t('./iniciar.sh', 2500); await t('curl localhost:8080', 5000); }],
];

(async () => {
  const [ini, fim] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? FASES.length)];
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL); await sleep(1500);
  await p.click(`.cel-usuario:has-text("${USUARIO}")`); await p.waitForSelector('.cel-card', { timeout: 15000 }); await sleep(800);
  await p.screenshot({ path: `${SP}/cel-niveis.png` });
  let falhas = 0;
  for (let i = ini - 1; i < fim; i++) {
    const [titulo, roteiro] = FASES[i];
    const t0 = Date.now();
    const card = p.locator('.cel-card', { has: p.locator('b', { hasText: titulo }) }).first();
    await card.scrollIntoViewIfNeeded(); await card.click();
    await p.waitForSelector('.lc-papel', { timeout: 10000 }); await sleep(600);
    if (i === ini - 1) await p.screenshot({ path: `${SP}/cel-livro-${i + 1}.png` });
    await p.click('.lc-pontos i >> nth=-1'); await sleep(500);
    await p.click('.lc-acoes .cel-comecar');
    await p.waitForSelector('.cel-vidro .xp-term', { timeout: 90000 }); await sleep(2500);
    let cur = (await p.locator('.cel-vidro .xp-term:visible').getAttribute('data-node')) ?? 'node-1';
    const t = async (c, ms = 2500) => {
      if (await p.locator('.cel-feito-caixa').count()) return; // a fase já fechou
      await p.click(`.cel-vidro .xp-term[data-node="${cur}"]`);
      if (c === '\x03') await p.keyboard.press('Control+C'); else await p.keyboard.type(c + '\n', { delay: 4 });
      await sleep(ms);
    };
    const k = async (...ks) => { for (const x of ks) { await p.keyboard.press(x); await sleep(300); } };
    const aba = async (n) => { if (await p.locator('.cel-feito-caixa').count()) return; await p.click(`.cel-abas button:has-text("${n}")`); if (n !== 'navegador') cur = n; await sleep(800); };
    await roteiro(t, { k, p, aba });
    let ok = false;
    for (let w = 0; w < 30 && !ok; w++) { ok = (await p.locator('.cel-feito-caixa').count()) > 0; if (!ok) await sleep(1000); }
    await p.screenshot({ path: `${SP}/cel-${String(i + 1).padStart(2, '0')}.png` });
    const conta = await p.locator('.cel-conta').innerText().catch(() => '?');
    console.log(`${ok ? 'OK  ' : 'FALHOU'} ${titulo} (${conta}) em ${Math.round((Date.now() - t0) / 1000)}s`);
    if (!ok) {
      falhas++;
      await p.click('.cel-papel').catch(() => {}); await sleep(400);
      console.log('   ' + (await p.locator('.cel-lista').innerText().catch(() => '')).replace(/\n/g, ' | '));
      await p.click('.cel-voltar');
    } else await p.click('.cel-feito-caixa .cel-comecar');
    await p.waitForSelector('.cel-card', { timeout: 15000 }); await sleep(800);
  }
  console.log(errs.length ? `erros na página: ${errs.join(' | ')}` : 'sem erros na página');
  await b.close();
  process.exit(falhas ? 1 : 0);
})();
