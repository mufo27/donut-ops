const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

async function responsive(p, login) {
  const heading = p.locator("main h1").first();
  await heading.waitFor();
  for (const width of [375, 768, 1920]) {
    await p.setViewportSize({ width, height: 812 });
    for (const dark of [false, true]) {
      await p.evaluate(
        (dark) => document.documentElement.classList.toggle("dark", dark),
        dark,
      );
      await p.waitForTimeout(350);
      const result = await p.evaluate((dark) => {
        const root = document.documentElement;
        root.classList.toggle("dark", dark);
        const main = document.querySelector("main");
        const color = (v) => {
          const rgb = v
            .match(/\d+/g)
            .slice(0, 3)
            .map((n) => Number(n) / 255)
            .map((n) =>
              n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4,
            );
          return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] + 0.05;
        };
        const style = getComputedStyle(document.body);
        const ratio = color(style.color) / color(style.backgroundColor);
        main.scrollTop = main.scrollHeight;
        const scroll =
          main.scrollTop > 0 || main.scrollHeight <= main.clientHeight;
        main.scrollTop = 0;
        return {
          contrast: Math.max(ratio, 1 / ratio),
          scroll,
          overflow: Math.max(
            root.scrollWidth - root.clientWidth,
            main.scrollWidth - main.clientWidth,
          ),
        };
      }, dark);
      assert.ok(
        result.contrast >= 4.5 && result.scroll,
        JSON.stringify(result),
      );
      assert.ok(
        result.overflow <= 1,
        login + " " + width + " " + JSON.stringify(result),
      );
      if (login === "admin")
        assert.ok(
          await p
            .locator("td")
            .first()
            .evaluate(
              (el) =>
                getComputedStyle(el).color ===
                getComputedStyle(document.body).color,
            ),
        );
      if (
        ["before", "after"].includes(process.env.QA_CAPTURE) &&
        login === "admin" &&
        width === 375 &&
        !dark
      )
        await p.screenshot({
          path: "docs/mobile-" + process.env.QA_CAPTURE + ".png",
        });
    }
    if (width === 375) {
      await p.getByRole("button", { name: "เปิดเมนู", exact: true }).tap();
      await p.locator("nav:visible").first().waitFor();
      await p.keyboard.press("Escape");
    }
    await p.keyboard.press("Control+k");
    const search = p.getByPlaceholder("ชื่อเมนูหรือกลุ่มงาน");
    await search.fill("ค้นหาข้อมูลสาขาที่ไม่มีอยู่ในระบบ".repeat(5));
    await p.keyboard.press("Tab");
    assert.ok(
      await p.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"]'),
      ),
    );
    await p.keyboard.press("Escape");
    await search.waitFor({ state: "hidden" });
  }
}
module.exports = async function browserChecks(base, signIn) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 1366, height: 850 },
    });
    const loginPage = await context.newPage();
    await loginPage.goto(base + "/login");
    assert.equal(await loginPage.locator("#password").inputValue(), "");
    assert.equal(await loginPage.getByText(/บัญชีทดลอง/).count(), 0);
    await loginPage.close();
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
    await page.getByText("แดชบอร์ดระบบ").first().waitFor();
    assert.equal(await page.getByText("งานและการอนุมัติ").count(), 0);
    await page.goto(base + "/approvals");
    await page.getByRole("button", { name: /รอฉันอนุมัติ/ }).waitFor();
    await page.getByRole("button", { name: /ประวัติ ·/ }).click();
    if (process.env.QA_CAPTURE)
      await page.screenshot({ path: "docs/work-queue.png" });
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
    await button("พักบิล").click();
    await button("เรียกบิลคืน").click();
    const cash = page.getByPlaceholder(/เงินรับ/);
    await cash.fill("0");
    assert.ok(await pay.isDisabled());
    await cash.fill("10000");
    await page.getByText(/^เงินทอน/).waitFor();
    const scan = page.getByPlaceholder("สแกนบาร์โค้ด + Enter");
    for (let n = 0; n < 2; n++) {
      const scanned = page.waitForResponse((r) =>
        r.url().includes("products/lookup"),
      );
      await scan.fill("8850000000003");
      await scan.press("Enter");
      assert.equal((await scanned).status(), 200);
    }
    await page
      .locator("button:enabled")
      .filter({ hasText: /^รับเงิน$/ })
      .waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    await pay.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "รับเงิน" })
      .click();
    await page.getByText(/^ใบเสร็จ INV/).waitFor();
    if (process.env.QA_CAPTURE)
      await page.screenshot({ path: "docs/receipt.png" });
    await page.keyboard.press("Escape");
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
    if (process.env.QA_CAPTURE)
      await page.screenshot({ path: "docs/pos-mobile-dark.png" });
    const { active } = await admin("shifts?outletId=out_ud1");
    assert.ok(active.cash > 0);
    await button("จัดการกะ").click();
    await page
      .locator('select:has(option[value="close"])')
      .selectOption("close");
    await page.getByPlaceholder("เงินที่นับได้").fill(String(active.expected));
    await button("ปิดกะ").click();
    await button("ยืนยัน").click();
    await page.getByText("เปิดกะขาย", { exact: true }).waitFor();
    const manager = await signIn("sm-ud-01");
    const closed = (await manager("shifts?outletId=out_ud1")).history.find(
      (s) => s.id === active.id,
    );
    assert.equal(closed.variance, 0);
    await manager("shifts", {
      action: "approve",
      id: closed.id,
      outletId: "out_ud1",
    });
    await page.route("**/outlets?**", fail);
    await page.goto(base + "/master");
    await page.getByRole("tab", { name: "สาขา" }).click();
    await retry.first().waitFor();
    await page.unroute("**/outlets?**");
    await retry.first().click();
    await page
      .getByRole("cell", { name: /ตลาดบ้านห้วย/ })
      .first()
      .waitFor();
    await responsive(page, "admin");
    await page.keyboard.press("Control+k");
    await page.getByPlaceholder("ชื่อเมนูหรือกลุ่มงาน").fill("ข้อมูลหลัก");
    await page.getByRole("button", { name: "รายการโปรด ข้อมูลหลัก" }).click();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1366, height: 850 });
    await page.getByText("เมนูโปรด").waitFor();
    await page.getByRole("button", { name: "ย่อแถบเมนู" }).click();
    await page.reload();
    await page.getByRole("button", { name: "แสดงแถบเมนู" }).waitFor();
    await page.getByRole("button", { name: "แสดงแถบเมนู" }).click();
    await page.getByRole("tab", { name: "สินค้า", exact: true }).click();
    await page.getByPlaceholder("ค้นหาในตาราง…").fill("D003");
    await page.getByRole("cell", { name: "D003", exact: true }).waitFor();
    const file = await context.request.get(
      base + "/api/v1/products?page=1&q=D003&export=csv",
    );
    assert.equal(file.status(), 200);
    assert.match(await file.text(), /D003/);
    assert.doesNotMatch(await file.text(), /D002/);
    if (process.env.QA_CAPTURE)
      await page.screenshot({ path: "docs/master-dark.png" });
    for (const [login, path, label] of [
      ["exec", "executive", "ภาพรวมผู้บริหาร"],
      ["account", "receiving", "ต้นทุนจัดซื้อ"],
      ["manager", "dispatch", "ติดตามการจัดส่ง"],
      ["produce", "stock-requests", "คำขอจากสาขา"],
      ["sm-ud-01", "stock", "สต๊อกร้าน"],
      ["cashier", "dispatch", "ตรวจรับสินค้า"],
    ]) {
      const c = await browser.newContext({
        hasTouch: true,
        viewport: { width: 1366, height: 850 },
      });
      await signIn(login, c);
      const p = await c.newPage();
      p.setDefaultTimeout(8000);
      await p.goto(base + "/" + path);
      await p.getByRole("heading", { name: label, exact: true }).waitFor();
      await p.locator("nav").getByText(label, { exact: true }).waitFor();
      assert.equal(await p.locator("nav").getByText("เอกสาร API").count(), 0);
      if (login === "cashier" || login === "manager")
        assert.equal(
          await p.getByText("สั่งสินค้าเข้าร้าน", { exact: true }).count(),
          0,
        );
      if (["manager", "account", "sm-ud-01", "produce"].includes(login)) {
        await p.goto(base);
        await p.getByRole("button", { name: "30 วัน", exact: true }).click();
        assert.equal(await p.getByText("งานและการอนุมัติ").count(), 0);
        await p.goto(base + "/approvals");
        await p.getByRole("button", { name: /รอฉันอนุมัติ/ }).waitFor();
        await p.getByText("ยอดขาย 30 วัน", { exact: true }).waitFor();
        await p.getByText("ดูยอดขายรายวันและสินค้า").click();
        await p.locator(".recharts-wrapper").first().waitFor();
      }
      await responsive(p, login);
      await c.close();
    }
  } finally {
    await browser.close();
  }
};
