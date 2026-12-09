import { expect, test } from "@playwright/test";

/**
 * A vitrine do SRE Journey mostra as imagens e o vídeo do jogo.
 *
 * A primeira versão saiu com todas as imagens quebradas no GitHub Pages: o
 * `url()` das páginas põe barra no fim (`desktop.webp/`), o preview local do
 * Astro aceita e serve o arquivo, e o Pages responde 404. Por isso este teste
 * cobra a forma do endereço, e não só que a imagem carregou aqui.
 */
test("a página do SRE Journey tem imagens e vídeo com endereço de arquivo", async ({ page }) => {
  await page.goto("sre-journey/");
  await expect(page.locator(".site-nav a[aria-current=page]")).toHaveText("SRE Journey");

  const fontes = await page.evaluate(() => [
    ...[...document.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? ""),
    ...[...document.querySelectorAll("video")].flatMap((v) => [v.getAttribute("poster") ?? "", v.getAttribute("src") ?? ""]),
  ]);
  expect(fontes.length).toBeGreaterThanOrEqual(6);
  for (const f of fontes) expect(f, `fonte com barra no fim: ${f}`).not.toMatch(/\/$/);

  // as locais existem de verdade (o vídeo fica numa release do GitHub: fora)
  for (const f of fontes.filter((f) => f.startsWith("/"))) {
    const r = await page.request.get(f);
    expect(r.status(), f).toBe(200);
  }
});
