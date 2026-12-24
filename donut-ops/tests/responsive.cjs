const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const routes = {
  admin: [
    "",
    "master",
    "settings",
    "roles",
    "audit",
    "notifications",
    "api-docs",
  ],
  exec: [
    "executive",
    ...["warehouse", "stores", "finance", "products", "waste"].map(
      (x) => "executive/" + x,
    ),
  ],
  account: ["", "sales", "shifts", "expenses", "waste", "wholesale"],
  manager: ["", "approvals", "dispatch"],
  produce: [
    "",
    "receiving",
    "trips",
    "stock-requests",
    "replenishment",
    "dispatch",
  ],
  "sm-ud-01": ["", "stock", "wholesale", "waste"],
  cashier: ["", "pos", "dispatch"],
};
module.exports = async function checkLayouts(base, signIn) {
  const browser = await chromium.launch({ channel: "chrome" });
  const failures = [];
  try {
    for (const [login, paths] of Object.entries(routes)) {
      const context = await browser.newContext({ hasTouch: true });
      await context.route("https://fonts.**", (route) => route.abort());
      if (login === "admin") {
        const loginPage = await context.newPage();
        await loginPage.goto(base + "/login");
        for (const [width, height] of [
          [320, 568],
          [812, 375],
          [1366, 768],
        ]) {
          await loginPage.setViewportSize({ width, height });
          await loginPage.locator("#password").waitFor();
          assert.ok(
            await loginPage.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await loginPage.close();
      }
      await signIn(login, context);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (error) => {
        console.log(
          "QA page error",
          login,
          new URL(page.url()).pathname,
          error.name,
        );
        failures.push([login, "pageerror"]);
      });
      page.on("response", (res) => {
        const url = new URL(res.url());
        if (url.pathname.startsWith("/api/v1/") && res.status() >= 400) {
          console.log("QA request error", login, url.pathname, res.status());
          failures.push([login, url.pathname, res.status()]);
        }
      });
      for (const path of paths) {
        console.log("QA", login, path);
        await page.goto(base + "/" + path);
        await page
          .locator(path === "api-docs" ? ".swagger-ui" : "main")
          .first()
          .waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(new URL(page.url()).pathname, "/" + path);
        await page.waitForTimeout(300);
        if (path === "master" && login === "admin") {
          for (const tab of await page.getByRole("tab").all()) {
            await tab.click();
            await page.getByRole("tabpanel").first().waitFor();
          }
        }
        for (const [width, height] of [
          [320, 568],
          [375, 812],
          [812, 375],
          [768, 1024],
          [1024, 768],
          [1366, 768],
          [1920, 1080],
        ]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(
            (dark) => document.documentElement.classList.toggle("dark", dark),
            width === 375 || width === 1024,
          );
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
          );
          if (width === 320) {
            await page.waitForTimeout(400);
            if (path === "") {
              await page.locator("header button:visible").first().tap();
              await page.locator("nav:visible").first().waitFor();
              await page.keyboard.press("Escape");
              await page
                .locator("nav:visible")
                .first()
                .waitFor({ state: "hidden" });
              await page.keyboard.press("Control+k");
              const dialog = page.getByRole("dialog").first();
              await dialog.waitFor();
              assert.ok(
                await dialog.evaluate(
                  (el) =>
                    el.scrollWidth <= el.clientWidth + 1 &&
                    el.getBoundingClientRect().bottom <= innerHeight + 1,
                ),
              );
              await page.keyboard.press("Escape");
              await dialog.waitFor({ state: "hidden" });
            }
          }
          const issue = await page.evaluate(() => {
            for (const el of [
              document.documentElement,
              document.querySelector("main"),
              document.querySelector("header"),
            ]) {
              if (!el || el.scrollWidth <= el.clientWidth + 1) continue;
              const boundary = el.getBoundingClientRect().left + el.clientWidth;
              const offender = [
                ...el.querySelectorAll("div,button,input,span,select"),
              ].find(
                (x) =>
                  x.getBoundingClientRect().right > boundary + 1 &&
                  !x.closest(".overflow-auto,.overflow-x-auto,table"),
              );
              return [
                el.tagName,
                el.scrollWidth - el.clientWidth,
                offender?.className?.toString(),
                offender?.parentElement?.className,
              ];
            }
          });
          if (issue) {
            console.log(
              "QA overflow",
              login,
              path,
              width,
              JSON.stringify(issue),
            );
            failures.push([login, path, width]);
          }
        }
      }
      await context.close();
    }
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
};
