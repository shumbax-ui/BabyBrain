import { chromium } from "playwright-core";
const b = await chromium.launch({ headless: true });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:4290");
  await p.waitForSelector("h1");
  for (let i = 0; i < 13; i++) {
    await p.locator("aside button").nth(i).click();
    console.log(await p.locator("h1").innerText());
    if (i === 8) {
      await p.getByText("Compară Pampers cu Huggies").click();
      console.log(await p.locator("pre").innerText());
    }
    if (i === 4) {
      await p.getByText("Adaugă", { exact: true }).click();
      await p.locator("[name=name]").fill("Test interfață temporar");
      await p.getByText("Salvează", { exact: true }).click();
      await p
        .locator("article")
        .filter({ hasText: "Test interfață temporar" })
        .waitFor();
      await p.reload().catch(() => {});
      await p.locator("aside button").nth(4).click();
      const item = p
        .locator("article")
        .filter({ hasText: "Test interfață temporar" });
      p.on("dialog", (d) => d.accept());
      await item.locator('[aria-label="Șterge"]').click();
      await item.waitFor({ state: "detached" });
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  console.log("mobile", await p.evaluate(() => document.body.scrollWidth));
} finally {
  await b.close();
}
