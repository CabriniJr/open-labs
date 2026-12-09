// Joga a campanha pela UI, como uma pessoa: liga, entra no usuário, atende o
// Marcão e, para cada fase, Jogar → Faculdade (a aula) → Começar o desafio →
// digita os comandos nos terminais e espera os objetivos fecharem.
//
// Uso (com uma engine de teste numa porta e HOME separados):
//   HOME=/tmp/sj-e2e ./bin/sre-journey -addr 127.0.0.1:7778 -tudo-liberado &
//   SJ_URL=http://127.0.0.1:7778/ SJ_USUARIO=Teste node e2e/campanha.cjs [primeira] [última]
// No tablet (engine do APK com -tudo-liberado, via adb forward tcp:7780 tcp:7778):
//   SJ_URL=http://127.0.0.1:7780/ SJ_TELA=1317x823 node e2e/campanha.cjs 17 18
// Precisa do Playwright (npm i playwright) e do Chrome do sistema.
// Cuidado: duas engines usam os mesmos nomes de máquina (sj-*). Não jogue no
// jogo de verdade enquanto o e2e roda, e não feche o jogo: ele remove as sj-*.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const SP = process.env.SJ_SAIDA || __dirname; // onde vão as capturas
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.env.SJ_URL || 'http://127.0.0.1:7778/';
const USUARIO = process.env.SJ_USUARIO || 'Teste';
// grava um arquivo na máquina pela entrada padrão (o jogador faria no editor)
const grava = (node, caminho, conteudo) => execSync(`docker exec -i sj-${node} bash -c ${JSON.stringify(`cat > ${caminho}`)}`, { input: conteudo, stdio: ['pipe', 'pipe', 'pipe'] });
const ex = (node, cmd) => execSync(`docker exec -i sj-${node} bash -c ${JSON.stringify(cmd)}`, { stdio: 'pipe' }).toString();
// o servidor da fase 5 resolvido (o jogador escreveria no editor)
const GO = `// escrito pelo jogador (e2e)
package main

import (
\t"fmt"
\t"log"
\t"net/http"
)

func pagina(w http.ResponseWriter, r *http.Request) {
\tfmt.Fprintln(w, "<h1>cooperativa</h1>")
}

func main() {
\tlog.Println("servidor da cooperativa subindo na :8080")
\thttp.HandleFunc("/", pagina)
\tlog.Fatal(http.ListenAndServe(":8080", nil))
}
`;
const FASES = [
  ['Olá, máquina', 'node-1', async (t) => { await t('hostnme'); await t('hostname'); await t('whoami'); await t('pwd'); await t('ls --help | head -3'); }],
  ['Arquivos e pastas', 'node-1', async (t) => { await t('ls -a'); await t('cat etc/os-release'); await t('cat /etc/os-release'); await t('mkdir -p projetos'); await t('touch projetos/notas.txt'); await t('echo "Aluno de Teste" >> projetos/notas.txt'); await t('cat notas.txt'); await t('cd projetos && cat notas.txt'); }],
  ['Editar no terminal', 'node-1', async (t, aba, p) => {
    // o nano de verdade, pelas teclas (F6 = Ctrl+W: o navegador fecha a aba com Ctrl+W)
    const k = async (...ks) => { for (const x of ks) { await p.keyboard.press(x); await sleep(250); } };
    const grava = async () => { await k('Control+o'); await sleep(400); await k('Enter'); };
    await t('nano loja.conf', 2500); await k('End', 'Backspace', 'Backspace'); await p.keyboard.type('8080'); await grava(); await k('Control+x'); await sleep(1500);
    await t('nano loja.conf', 2500); await k('End', 'Enter'); await p.keyboard.type('log=/var/log/loja'); await grava(); await k('Control+x'); await sleep(1500);
    await t('cat loja.conf');
    await t('nano tarefas.txt', 2500); await p.keyboard.type('lavar a caneca\nestudar nano\npedir aumento'); await grava(); await k('Control+x'); await sleep(1500);
    await t('nano servicos.conf', 2500); await k('F6'); await p.keyboard.type('timeout=5'); await k('Enter', 'End', 'Backspace'); await p.keyboard.type('30'); await grava(); await sleep(1500);
    await k('F6'); await p.keyboard.type('debug'); await k('Enter', 'Control+k'); await grava(); await k('Control+x'); await sleep(2500);
  }],
  ['Texto e pipes', 'node-1', async (t) => { await t('wc -l logs/acesso.log'); await t('grep -c 500 logs/acesso.log'); await t(`grep -c '" 500 ' logs/acesso.log`); await t(`grep '" 500 ' logs/acesso.log | wc -l > erros.txt`); await t(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -3`); await t(`grep '" 500 ' logs/acesso.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > culpado.txt`, 4000); }],
  ['Usuários e permissões', 'node-1', async (t) => { await t('id'); await t('useradd -m deploy'); await t('./deploy.sh'); await t('chmod +x deploy.sh'); await t('./deploy.sh'); await t('chmod 600 segredo.env'); await t('su deploy -c "cat /root/segredo.env"', 4000); }],
  ['Processos', 'node-1', async (t) => { await t('ps aux'); await t('sleep 300 &'); await t('jobs'); await t('kill %1', 4000); }],
  ['Variáveis de ambiente', 'node-1', async (t) => { await t('env | head -5'); await t('echo $PATH'); await t('python3 vitrine.py'); await t('export LOJA_NOME=Cooperativa'); await t('export LOJA_COR=verde'); await t('python3 vitrine.py', 2500); await t('LOJA_COR=vermelho python3 vitrine.py', 4000); }],
  ['Memória, CPU e disco', 'node-1', async (t) => { await t('free -m'); await t('ps aux --sort=-%cpu | head -3'); await t('kill $(pgrep -f ^minerador)', 2500); await t('df -h /'); await t('du -sh dados/*'); await t('rm dados/tmp/core.dump', 4000); }],
  ['Endereço e nome', 'node-1', async (t, aba) => { await t('ip a'); await t('ping -c 2 node-2'); await t('getent hosts node-2');
    // o node-2 começa sem aba: entra por ssh (na 1ª vez pergunta da chave), e a aba abre
    await t('ssh node-2', 3000); await t('yes', 3500); await t('ping -c 2 10.77.0.11', 4000); await t('exit'); }],
  ['tour por Go (1)', 'node-1', async (t) => {
    await t('cd ~/tour && go run ola.go', 6000);
    const ola = (corpo, imp = '"fmt"') => grava('node-1', '/root/tour/ola.go', `package main\n\nimport (\n\t${imp}\n)\n\n${corpo}\n`);
    ola('func main() {\n\tfmt.Println("bom dia, cooperativa")\n}'); await t('go run ola.go', 5000);
    ola('func main() {\n\tnome := "Ana"\n\tfmt.Println("olá,", nome)\n}'); await t('go run ola.go', 5000);
    ola('func saudacao(nome string) string {\n\treturn "olá, " + nome\n}\n\nfunc main() {\n\tnome := "Ana"\n\tfmt.Println(saudacao(nome))\n}'); await t('go run ola.go', 5000);
    ola('func saudacao(nome string) string {\n\treturn "olá, " + nome\n}\n\nfunc main() {\n\tnome := "Ana"\n\tfmt.Fprintln(os.Stdout, saudacao(nome))\n}', '"fmt"\n\t"os"'); await t('go run ola.go', 5000);
    await t('go build -o ola ola.go && ./ola', 6000);
  }],
  ['tour por Go (2)', 'node-1', async (t) => {
    await t('cd ~/tour && go run relogio.go', 7000); await t('\x03', 1500);
    await t('go build -o relogio relogio.go && ./relogio > relogio.log &', 6000); await t('jobs'); await t('tail -3 relogio.log'); await t('kill %1', 3000);
    await t('go build -o web web.go && ./web &', 9000); await t('curl -i localhost:8080'); await t('go doc net/http.HandleFunc', 5000);
    grava('node-1', '/root/tour/web.go', `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n)\n\nfunc oi(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintln(w, "oi")\n}\n\nfunc main() {\n\thttp.HandleFunc("/", oi)\n\tlog.Println("subindo na :8080")\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`);
    await t('jobs'); await t('kill %%', 5000); await t('go build -o web web.go && ./web &', 9000); await t('curl localhost:8080'); await t('./web', 5000);
  }],
  ['tour por Go (3)', 'node-1', async (t) => {
    const R = (inicio, extra = '', rotas = '') => grava('node-1', '/root/tour/rotas.go', `package main\n\nimport (\n\t"fmt"\n\t"log"\n\t"net/http"\n)\n\nfunc inicio(w http.ResponseWriter, r *http.Request) {\n${inicio}\n}\n${extra}\nfunc main() {\n\thttp.HandleFunc("/", inicio)\n${rotas}\tlog.Println("subindo na :8080")\n\tlog.Fatal(http.ListenAndServe(":8080", nil))\n}\n`);
    R('\tfmt.Fprintln(w, "você pediu", r.URL.Path)');
    await t('cd ~/tour'); await t('go build -o rotas rotas.go && ./rotas &', 12000); await t('curl localhost:8080/qualquer/coisa', 3000);
    const saude = '\nfunc saude(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintln(w, "ok")\n}\n';
    R('\tfmt.Fprintln(w, "você pediu", r.URL.Path)', saude, '\thttp.HandleFunc("/saude", saude)\n'); await sleep(2500);
    const nf = '\tif r.URL.Path != "/" {\n\t\thttp.NotFound(w, r)\n\t\treturn\n\t}\n\tfmt.Fprintln(w, "você pediu", r.URL.Path)';
    R(nf, saude, '\thttp.HandleFunc("/saude", saude)\n'); await sleep(2500);
    await t('kill %%', 3000); await t('go build -o rotas rotas.go && ./rotas &', 12000);
    await t('curl -i localhost:8080/saude'); await t('curl -i localhost:8080/nada', 3000);
    const ola = saude + '\nfunc ola(w http.ResponseWriter, r *http.Request) {\n\tnome := r.URL.Query().Get("nome")\n\tfmt.Fprintln(w, "olá,", nome)\n}\n';
    R(nf, ola, '\thttp.HandleFunc("/saude", saude)\n\thttp.HandleFunc("/ola", ola)\n'); await sleep(2500);
    await t('kill %%', 3000); await t('go build -o rotas rotas.go && ./rotas &', 12000); await t("curl 'localhost:8080/ola?nome=Ana'", 4000);
  }],
  ['primeiro servidor', 'node-1', async (t) => { await t('go doc ListenAndServe', 8000); await t('go doc net/http.ListenAndServe', 8000); await t('cd ~/site && go run main.go', 25000); await t('\x03'); execSync(`docker exec -i sj-node-1 sh -c 'cat > /root/site/main.go'`, { input: GO }); await sleep(2500); await t('go run main.go &', 25000); await t('ss -ltnp'); await t('curl localhost:8080', 3000); }],
  ['Cliente e servidor', 'node-1', async (t, aba, p) => { await t('cd ~/site && go run main.go &', 25000); await t('ssh node-2', 3000); await t('yes', 3500); await t('curl localhost:8080'); await t('curl http://node-1:8080/'); await t('curl -i http://node-1:8080/'); await t('curl http://node-1:9090/', 3000); execSync(`curl -s -o /dev/null -H 'Host: node-1-8080.localhost' ${URL}`); }],
  ['O container por dentro', 'node-1', async (t) => { await t("cat /proc/1/cmdline | tr '\\0' ' '"); await t('lsns'); await t('free -m'); await t('cat /sys/fs/cgroup/memory.max'); await t('echo $((268435456/1024/1024)) > limite.txt'); await t('python3 comilao.py', 6000); await t('echo $? > codigo.txt', 4000); }],
  ['Quando o serviço não sobe', 'node-1', async (t) => { await t('cd loja'); await t('./iniciar.sh'); await t('chmod +x iniciar.sh'); await t('./iniciar.sh', 2500); await t('tail -4 loja.log'); await t('export LOJA_MODO=prod'); await t('./iniciar.sh', 2500); await t('ss -ltnp'); await t('kill $(pgrep -f ^loja-velha)', 2000); await t('./iniciar.sh', 2500); await t('curl localhost:8080', 5000); }],
  ['Entrando no cluster', 'estacao', async (t) => { await t('kubectl get nodes', 4000); await t('kubectl config use-context sj', 3000); await t('kubectl get nodes'); await t('kubectl get ns'); await t('kubectl create namespace loja'); await t('kubectl config set-context --namespace=loja'); await t('kubectl config set-context --current --namespace=loja', 4000); }],
  ['Deployment e réplicas', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl create namespace loja'); await t('kubectl config set-context --current --namespace=loja', 3000); await t('kubectl create deployment web --image=docker.io/sre-journey/node:0.1 -- python3 -m http.server 80', 15000); await t('kubectl get deploy,rs,pods'); await t('kubectl scale deployment web --replicas=3', 15000); await t('kubectl delete pod web-$(kubectl get pods -o name | grep web- | head -1 | cut -d- -f2-)', 15000); }],
  ['Service', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f web.yaml', 3000); await t('kubectl config set-context --current --namespace=loja', 12000); await t('kubectl get pods --show-labels'); await t('kubectl expose deployment web --port 80', 3000); await t('kubectl get endpoints web'); await t('curl -m 3 10.43.0.1', 4500); await t('kubectl port-forward svc/web 8080:80 &', 5000); await t('curl -s localhost:8080 | head -3', 3000); }],
  ['Configuração e segredos', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f vitrine.yaml', 3000); await t('kubectl config set-context --current --namespace=loja', 15000); await t('kubectl get pods', 2000); await t('kubectl describe pod -l app=vitrine | tail -4'); await t('kubectl create configmap loja-config --from-literal=LOJA_NOME=Cooperativa --from-literal=LOJA_COR=verde'); await t('kubectl create secret generic loja-segredo --from-literal=PAGAMENTO_TOKEN=tk_123', 20000); await t('kubectl logs deploy/vitrine'); await t("kubectl get secret loja-segredo -o jsonpath='{.data.PAGAMENTO_TOKEN}' | base64 -d; echo"); await t('kubectl create configmap loja-config --from-literal=LOJA_NOME=Cooperativa --from-literal=LOJA_COR=azul --dry-run=client -o yaml | kubectl apply -f -'); await t('kubectl rollout restart deployment vitrine', 25000); await t('kubectl logs deploy/vitrine', 4000); }],
  ['Limites de memória', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f relatorio.yaml', 3000); await t('kubectl config set-context --current --namespace=loja', 25000); await t('kubectl get pods'); await t("kubectl describe pod -l app=relatorio | grep -A4 'Last State'"); ex('estacao', "sed -i 's/memory: 48Mi.*/memory: 192Mi/' /root/relatorio.yaml"); await t('kubectl apply -f relatorio.yaml', 25000); await t('kubectl logs deploy/relatorio'); ex('estacao', "sed -i 's/^\\( *\\)limits:/\\1requests: { memory: 128Mi }\\n\\1limits:/' /root/relatorio.yaml"); await t('kubectl apply -f relatorio.yaml', 25000); await t('kubectl get pods', 4000); }],
  ['Saúde (probes)', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f api.yaml', 3000); await t('kubectl config set-context --current --namespace=loja', 20000); await t('kubectl port-forward deploy/api 8080:80 &', 4000); await t('curl -m 3 localhost:8080/travar', 4000); await t('kubectl get pods'); ex('estacao', "sed -i 's|# livenessProbe: (escreva aqui)|livenessProbe: { httpGet: { path: /saude, port: 80 }, periodSeconds: 3, failureThreshold: 2 }|' /root/api.yaml"); await t('kubectl apply -f api.yaml', 25000); await t('kubectl port-forward deploy/api 8081:80 &', 4000); await t('curl -m 3 localhost:8081/travar', 18000); await t('kubectl get pods'); ex('estacao', "sed -i 's|# readinessProbe: (escreva aqui)|readinessProbe: { httpGet: { path: /pronto, port: 80 }, periodSeconds: 2 }|' /root/api.yaml"); await t('kubectl apply -f api.yaml', 25000); await t('kubectl get pods', 4000); }],
  ['Sua primeira stack', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f stack/00-base.yaml'); await t('kubectl config set-context --current --namespace=loja', 3000); for (const f of ['estoque', 'api', 'loja']) await t(`kubectl apply -f stack/${f}.yaml`, 8000); await t('kubectl delete pod -l app=estoque', 8000); await t('kubectl apply -f stack/cliente.yaml', 20000); await t('kubectl scale deployment estoque --replicas=0', 20000); await t('kubectl scale deployment estoque --replicas=1', 25000); }],
  ['Quando uma peça cai', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl apply -f app.yaml', 3000); await t('kubectl config set-context --current --namespace=loja', 15000); await t('kubectl get pods'); await t('kubectl logs deploy/api'); await t('kubectl describe pod -l app=api | tail -6'); await t('kubectl logs deploy/site', 3000); await t(`sed -i 's#node:0.9#node:0.1#; s#\\[python3, /srv/site/servidor.py\\]#[python3, -m, http.server, "80"]#' app.yaml && kubectl apply -f app.yaml`, 25000); }],
  ['Enxergar pela primeira vez', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl create namespace obs'); await t('kubectl config set-context --current --namespace=obs', 3000); await t("curl -s 'https://hub.docker.com/v2/repositories/prom/prometheus/tags?name=v3.5&page_size=5' | python3 -m json.tool | grep name", 6000); await t('kubectl apply -f obs/fila.yaml', 12000); ex('estacao', "sed -i \"s/\\['TODO'\\].*/['fila:8000']/\" /root/obs/prometheus.yaml"); await t('kubectl apply -f obs/prometheus.yaml', 4000); ex('estacao', "sed -i 's|prom/prometheus:TODO.*|prom/prometheus:v3.5.5|' /root/obs/prometheus.yaml"); await t('kubectl apply -f obs/prometheus.yaml && kubectl rollout status deploy/prometheus --timeout=240s', 90000); await t('kubectl port-forward svc/prometheus 9090:9090 &', 15000); await t('curl -s localhost:9090/api/v1/targets | grep -o health.....', 3000); await t("curl -s 'localhost:9090/api/v1/query?query=fila_pedidos'", 3000); await t('kubectl create deployment grafana --image=grafana/grafana:12.1.0 && kubectl expose deployment grafana --port 3000', 5000); await t('kubectl set env deployment/grafana GF_AUTH_ANONYMOUS_ENABLED=true GF_AUTH_ANONYMOUS_ORG_ROLE=Admin && kubectl rollout status deploy/grafana --timeout=300s', 120000); await t('kubectl port-forward svc/grafana 3000:3000 &', 3000); await t('until curl -s localhost:3000/api/health | grep -q ok; do sleep 2; done; echo pronto', 40000); await t(`curl -s -X POST localhost:3000/api/datasources -H 'Content-Type: application/json' -d '{"name":"prometheus","type":"prometheus","url":"http://prometheus:9090","access":"proxy"}'`, 5000); }],
  ['O alerta da fila', 'estacao', async (t) => { await t('kubectl config use-context sj'); await t('kubectl create namespace obs'); await t('kubectl config set-context --current --namespace=obs', 3000); await t('kubectl apply -f obs/fila.yaml && kubectl apply -f obs/prometheus.yaml && kubectl rollout status deploy/prometheus --timeout=240s', 90000); await t('kubectl port-forward svc/prometheus 9090:9090 &', 4000); await t("curl -s 'localhost:9090/api/v1/query?query=fila_pedidos'", 3000); execSync(`docker exec -i sj-estacao python3 - `, { input: require('fs').readFileSync('/tmp/claude-1000/s/479394060666/scratchpad/obs/regra.py') }); await t('kubectl apply -f obs/prometheus.yaml', 4000); await t('kubectl rollout restart deployment prometheus && kubectl rollout status deploy/prometheus', 40000); await t('pkill -f port-forward; kubectl port-forward svc/prometheus 9090:9090 &', 4000); await t('until curl -s localhost:9090/api/v1/alerts | grep -q firing; do sleep 3; done; curl -s localhost:9090/api/v1/alerts', 60000); }],
];
(async () => {
  const [ini, fim] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? FASES.length)];
  const b = await chromium.launch({ channel: 'chrome' });
  // SJ_TELA=1317x823 é a tela do Tab S10 FE (2304x1440 a 280 dpi)
  const [lw, lh] = (process.env.SJ_TELA || '1600x960').split('x').map(Number);
  const p = await (await b.newContext({ viewport: { width: lw, height: lh } })).newPage();
  // SJ_FOGO=marcao: o foguinho acende no quarto do Marcão em vez do terminal
  if (process.env.SJ_FOGO) await p.addInitScript((l) => localStorage.setItem('sj-foguinho-lugar', l), process.env.SJ_FOGO);
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const falas = []; 
  await p.goto(URL); await sleep(1500);
  await p.click('.boot-btn'); await sleep(300); await p.keyboard.press('Escape');
  // entra no usuário (ou cria, na primeira vez)
  await p.waitForSelector('.boot-u, .boot-novo', { timeout: 15000 }); await sleep(500);
  if (await p.locator(`.boot-u:has-text("${USUARIO}")`).count()) await p.click(`.boot-u:has-text("${USUARIO}")`);
  else { if (!(await p.locator('.boot-novo input').count())) await p.click('.boot-u.novo'); await p.fill('.boot-novo input', USUARIO); await p.click('.boot-novo button[type=submit]'); }
  await p.click('.ch-atender', { timeout: 20000, force: true }); await sleep(3000);
  for (let i = ini - 1; i < fim; i++) {
    const [titulo, no0, roteiro] = FASES[i];
    const t0 = Date.now();
    const ok = async () => { for (let k = 0; k < 8 && await p.locator('.win.dialog button:has-text("OK")').count(); k++) { await p.click('.win.dialog button:has-text("OK")', { timeout: 3000 }).catch(() => {}); await sleep(300); } };
    await ok();
    // o monitor retrô (parte 1) cobre a área de trabalho: desliga antes de ir aos Níveis
    if (await p.locator('.retro').count()) { await p.click('.rt-botoes button[title^="Desliga"]').catch(() => {}); await sleep(800); }
    if (!(await p.locator('.lv-card').count())) { await p.dblclick('.icons button.icon:has-text("Níveis")').catch(() => {}); await sleep(1500); }
    // casa pelo título do card (o texto do card de outra fase pode citar este título)
    await p.locator('.lv-card', { has: p.locator('.lv-t', { hasText: titulo }) }).first().locator('.xpbtn').click();
    // a aula: passa pelas páginas e começa o desafio na última
    await p.waitForSelector('.fc-passos li', { timeout: 15000 });
    const pags = (await p.locator('.fc-passos li').count()) - 1;
    await sleep(800);
    await p.screenshot({ path: `${SP}/c-${String(i + 1).padStart(2, '0')}-aula.png` });
    await p.click('.fc-passos li >> nth=-1'); await sleep(400);
    // o botão da aula (has-text não liga para maiúscula: "Recomeçar o tour" do Workspace também casaria)
    await p.click('.fc-app .lb-vai');
    await p.waitForSelector(`.xp-term[data-node="${no0}"] .xterm-rows`, { timeout: 120000, state: 'attached' });
    if (no0 === 'estacao') await p.waitForSelector('.dim-trilha button:not([disabled]):has-text("sj-k3s")', { timeout: 240000 }).catch(() => {});
    await sleep(3000);
    let cur = no0;
    const aba = async (n) => { await ok(); await p.click(`.xp-tab:has-text("${n}")`); cur = n; await sleep(1500); };
    const t = async (c, ms = 2200) => { if (process.env.SJ_PASSO) console.log(`  [${i + 1}] ${new Date().toTimeString().slice(0, 8)} ${c.slice(0, 60)}`); await ok(); await p.click(`.xp-term[data-node="${cur}"]`); if (c === '\x03') await p.keyboard.press('Control+C'); else await p.keyboard.type(c + '\n', { delay: 6 }); await sleep(ms); const bal = await p.locator('.bd-bubble .bd-text').innerText().catch(() => ''); if (bal && falas.at(-1) !== bal) falas.push(`[${i + 1}] ${c.slice(0, 40)} → ${bal.replace(/\s+/g, ' ').slice(0, 160)}`); };
    // fase de cluster: espera o kubectl da estação enxergar o contexto sj (o k3s leva um tempo para subir)
    if (no0 === 'estacao') for (let k = 0; k < 90; k++) { try { ex('estacao', 'kubectl --context sj get nodes >/dev/null 2>&1'); break; } catch { await sleep(2000); } }
    await roteiro(t, aba, p);
    let feito = false;
    for (let k = 0; k < 90 && !feito; k++) { const tx = await p.locator('text=/Objetivos \\(\\d+\\/\\d+\\)/').first().innerText({ timeout: 500 }).catch(() => ''); const m = tx.match(/\((\d+)\/(\d+)\)/); feito = !!m && m[1] === m[2] || (await p.locator('.win:has-text("Fase concluída"), .rt-ok').count()) > 0; if (!feito) await sleep(1000); }
    const objs = await p.locator('text=/Objetivos \\(\\d+\\/\\d+\\)/').first().innerText().catch(() => '?');
    console.log(`${i + 1}. ${titulo}: ${feito ? 'CONCLUÍDA' : 'NÃO CONCLUIU ' + objs} em ${Math.round((Date.now() - t0) / 1000)} s, aula de ${pags} páginas`);
    await p.screenshot({ path: `${SP}/c-${String(i + 1).padStart(2, '0')}-fim.png` });
    if (!feito) { const pend = await p.locator('.obj:not(.done), li:not(.done):has(.chk)').allInnerTexts().catch(() => []); console.log('  pendentes:', pend.join(' | ').slice(0, 300)); }
    await ok(); await sleep(8000); await ok();
  }
  console.log('--- falas do Marcão:'); for (const f of falas) console.log(f);
  console.log('errors', errs);
  await b.close();
})().catch((e) => { console.log('FALHOU', String(e).slice(0, 500)); process.exit(1); });
