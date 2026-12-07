// Mede a lente Planos na bancada (bench/planos.html): node tools/bench-planos.cjs [url]
// Duas fases de 8 s: com tráfego e parada (o custo de não fazer nada).
// Precisa do `npx vite` rodando (porta 5173 por padrão).
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:5173/bench/planos.html?apps=6&pods=3&rps=40';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--enable-gpu-rasterization'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Performance.enable');
  await p.goto(url);
  await p.waitForSelector('.pl-chip');
  await sleep(3000);
  const metr = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const fase = async (nome) => {
    await p.evaluate(() => {
      const w = window; w.__q = []; let u = performance.now();
      const f = (t) => { w.__q.push(t - u); u = t; w.__raf = requestAnimationFrame(f); }; w.__raf = requestAnimationFrame(f);
      w.__longas = 0; new PerformanceObserver((l) => { w.__longas += l.getEntries().length; }).observe({ type: 'longtask' });
    });
    const a = await metr();
    await sleep(8000);
    const z = await metr();
    const q = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return { q: window.__q, longas: window.__longas }; });
    const d = (k) => ((z[k] - a[k]) * 1000 / 8).toFixed(0);
    const ord = [...q.q].sort((x, y) => x - y);
    console.log(`${nome.padEnd(10)} script ${d('ScriptDuration')} ms/s · layout ${d('LayoutDuration')} ms/s (${((z.LayoutCount - a.LayoutCount) / 8).toFixed(0)}/s) · estilo ${d('RecalcStyleDuration')} ms/s · tarefa ${d('TaskDuration')} ms/s · p95 quadro ${ord[Math.floor(ord.length * 0.95)].toFixed(1)} ms · tarefas longas ${q.longas} · nós ${z.Nodes}`);
  };
  await fase('tráfego');
  await p.evaluate(() => window.__bench.parar());
  await sleep(9000); // a janela de 8 s esvazia
  await fase('parado');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
