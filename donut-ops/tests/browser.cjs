const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

module.exports = async function browserChecks(base, signIn) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 850 },
    });
    const admin = await signIn("admin", context);
    await admin("shifts", { outletId: "out_ud1", action: "open", amount: 10 });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.addInitScript(() =>
      localStorage.setItem("donutops.outlet", "out_ud1"),
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    const fail = (route) =>
      route.fulfill({ status: 503, json: { error: { message: "ทดสอบ" } } });
    const retry = button("ลองใหม่");
    await page.route("**/admin/console", fail);
    await page.goto(base);
    await retry.waitFor();
    assert.equal(await page.getByText("ยังไม่มีกิจกรรม").count(), 0);
    await page.unroute("**/admin/console");
    await retry.click();
    await page.getByText("แดชบอร์ดระบบ").waitFor();
    await page.goto(base + "/pos");
    const product = page
      .locator("button:enabled")
      .filter({ hasText: "พร้อมขาย" })
      .first();
    const pay = button("รับเงิน");
    const preview = "**/promotions/preview";
    await page.route(preview, fail);
    await product.click();
    await retry.waitFor();
    assert.ok(await pay.isDisabled());
    await page.unroute(preview);
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route(preview, async (route) => {
      await gate;
      await route.continue();
    });
    await retry.click();
    await product.click();
    assert.ok(await pay.isDisabled());
    release();
    await page
      .locator("button:enabled")
      .filter({ hasText: /^รับเงิน$/ })
      .waitFor();
    await page
      .getByRole("button", { name: /เลือกสาขา/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /ตลาดบ้านห้วย/ }).click();
    await page.getByText("ยังไม่มีสินค้า", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: /เลือกสาขา/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /เซ็นทรัลอุดร/ }).click();
    await page
      .locator("button:enabled")
      .filter({ hasText: /^รับเงิน$/ })
      .waitFor();
    await page.getByPlaceholder("ค้นหาเมนู").fill("ไม่มีสินค้านี้ในระบบ");
    await page.getByText("ไม่พบสินค้า", { exact: true }).waitFor();
    await context.setOffline(true);
    await page
      .getByText(/ออฟไลน์/)
      .first()
      .waitFor();
    await context.setOffline(false);
    await pay.waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await page.locator("html.dark").waitFor();
    await product.waitFor();
    await page.screenshot({ path: "docs/pos-mobile-dark.png" });
    await page.route("**/outlets", fail);
    await page.goto(base + "/master");
    await page.getByRole("tab", { name: "สาขา" }).click();
    await retry.first().waitFor();
    await page.unroute("**/outlets");
    await retry.first().click();
    await page
      .getByRole("cell", { name: /ตลาดบ้านห้วย/ })
      .first()
      .waitFor();
  } finally {
    await browser.close();
  }
};
