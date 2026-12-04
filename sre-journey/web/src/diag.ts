// Diagnóstico de desempenho: com ?diag na URL (flag -diag da engine), a página
// mede os quadros por segundo e manda para o log da engine a cada 2 s. Com
// ?diag=auto:<usuario>, ainda pula a intro sozinha (para medir sem ninguém
// clicando na janela nativa).
export const diag = new URLSearchParams(location.search).get('diag');
export const diagAuto = diag?.startsWith('auto:') ? diag.slice(5) : null;

if (diag) {
  let n = 0, pior = 0, ultimo = performance.now();
  const f = () => { const t = performance.now(); pior = Math.max(pior, t - ultimo); ultimo = t; n++; requestAnimationFrame(f); };
  requestAnimationFrame(f);
  let gl = '';
  try { const c = document.createElement('canvas').getContext('webgl'); const e = c?.getExtension('WEBGL_debug_renderer_info'); gl = e ? String(c!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'sem webgl'; } catch { gl = 'erro'; }
  setInterval(() => {
    const corpo = { fps: Math.round(n / 2), piorMs: Math.round(pior), tela: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, gl, workspace: !!document.querySelector('.xp-term'), canvas: document.querySelectorAll('canvas').length };
    n = 0; pior = 0;
    void fetch('/api/diag', { method: 'POST', body: JSON.stringify(corpo) }).catch(() => {});
  }, 2000);
}
