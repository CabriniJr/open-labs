import { expect, test } from "@playwright/test";

test("congestion: the showcase opens first, and the stack switch rebuilds the film from the model", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(String(e)));
  await page.goto("labs/congestion-window/");
  const vit = page.getByTestId("congestion-showcase");
  await expect(vit).toBeVisible();
  // Linux abre primeiro: o HyStart sai do slow start sem perda.
  await expect(vit.getByRole("button", { name: /HyStart: the RTT rises, slow start stops/ })).toBeVisible();
  await vit.getByRole("radio", { name: "RFC 5681 (Reno)" }).click();
  await expect(vit.getByRole("button", { name: /Overshoot: the queue overflows/ })).toBeVisible();
  await expect(vit.getByRole("button", { name: /HyStart: the RTT rises/ })).toHaveCount(0);
  await vit.getByRole("radio", { name: "Windows (CUBIC + HyStart++)" }).click();
  await expect(vit.getByRole("button", { name: /HyStart\+\+: slow down instead of stopping/ })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(erros).toEqual([]);
});

test("congestion: in the simulation, the textbook window stops at 64 and a loss halves it", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(String(e)));
  await page.goto("labs/congestion-window/");
  await page.getByRole("tab", { name: /Simulation/ }).click();
  const sim = page.getByTestId("congestion-simulation");
  await expect(sim).toBeVisible();

  await sim.getByRole("radio", { name: /Textbook/ }).click();
  for (let i = 0; i < 7; i++) await sim.getByRole("button", { name: "Next RTT" }).click();
  await expect(sim.getByTestId("cwnd")).toHaveText("65");
  await expect(sim.getByRole("status")).toContainText("Congestion Avoidance");

  await sim.getByRole("button", { name: /Lose a packet/ }).click();
  await expect(sim.getByTestId("ssthresh")).toHaveText("32");
  await sim.getByRole("button", { name: "Timeout" }).click();
  await expect(sim.getByTestId("cwnd")).toHaveText("1");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(erros).toEqual([]);
});
