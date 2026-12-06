// Diagnóstico de desempenho: com ?diag na URL (flag -diag da engine), a página
// mede os quadros por segundo e manda para o log da engine a cada 2 s. Com
// ?diag=auto:<usuario>, ainda pula a intro sozinha (para medir sem ninguém
// clicando na janela nativa).
export const diag = new URLSearchParams(location.search).get('diag');
export const diagAuto = diag?.startsWith('auto:') ? diag.slice(5) : null;

if (diag) {
  (window as unknown as { __sj3d: Record<string, number> }).__sj3d = { render: 0, moving: 0, tween: 0, anims: 0 };
  // ?sem=anim,3d,buddy,sombra,fundo: desliga partes da tela para achar o que pesa
  const sem = new URLSearchParams(location.search).get('sem')?.split(',') ?? [];
  for (const x of sem) document.documentElement.classList.add(`diag-sem-${x}`);
  const st = document.createElement('style');
  st.textContent = `
    .diag-sem-anim *, .diag-sem-anim *::before, .diag-sem-anim *::after { animation: none !important; transition: none !important; }
    .diag-sem-3d canvas { display: none !important; }
    .diag-sem-buddy .bd, .diag-sem-buddy .ch-toast { display: none !important; }
    .diag-sem-sombra * { box-shadow: none !important; text-shadow: none !important; filter: none !important; }
    .diag-sem-fundo .desk { background: #3a6ea5 !important; }
    .diag-sem-term .xp-term { display: none !important; }`;
  document.head.appendChild(st);
  let n = 0, pior = 0, ultimo = performance.now();
  const f = () => { const t = performance.now(); pior = Math.max(pior, t - ultimo); ultimo = t; n++; requestAnimationFrame(f); };
  requestAnimationFrame(f);
  let gl = '';
  try { const c = document.createElement('canvas').getContext('webgl'); const e = c?.getExtension('WEBGL_debug_renderer_info'); gl = e ? String(c!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'sem webgl'; } catch { gl = 'erro'; }
  setInterval(() => {
    const corpo = { fps: Math.round(n / 2), piorMs: Math.round(pior), tela: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, gl, workspace: !!document.querySelector('.xp-term'), canvas: document.querySelectorAll('canvas').length, sem: sem.join(','), quadros3d: { ...(window as unknown as { __sj3d: object }).__sj3d } };
    n = 0; pior = 0;
    void fetch('/api/diag', { method: 'POST', body: JSON.stringify(corpo) }).catch(() => {});
  }, 2000);
}
