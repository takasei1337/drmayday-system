const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        baseURL: process.env.BASE_URL || "http://localhost:3012",
        viewport: { width, height: 900 },
        hasTouch: width < 600,
      });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const click = (locator) =>
        width < 600 ? locator.tap() : locator.click();
      await page.goto("/login");
      await click(page.getByRole("button", { name: "Bác sĩ", exact: true }));
      await page.waitForURL("**/doctor");
      const search = page.locator(".v2-search input");
      await page.getByText("HS-1044", { exact: true }).waitFor();
      await search.fill("HS*44");
      await search.press("Enter");
      await page.waitForFunction(
        () => document.querySelectorAll("tbody tr").length === 1,
      );
      await click(search);
      await click(page.locator("[data-recent]").first());
      assert.equal(await search.inputValue(), "HS*44");
      await click(search);
      await click(page.getByRole("button", { name: /Xóa tất cả lịch sử/ }));
      await page.getByText("Chưa có tìm kiếm gần đây.").waitFor();
      await page.keyboard.press("Escape");
      const row = page.locator("tbody tr").first();
      assert.equal(
        await row.getByRole("button", { name: /Tiếp nhận/ }).count(),
        1,
      );
      await click(row.locator('[aria-haspopup="menu"]'));
      await click(page.getByRole("menuitem", { name: "Xem chi tiết" }));
      await page.waitForURL("**/overview?recordId=1044**");
      await page.goto("/doctor/patients/301");
      const type = page.getByRole("combobox", { name: "Thể bệnh của đợt mới" });
      await type.waitFor();
      await click(type);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.waitForFunction(
        () =>
          document.querySelector('select[aria-label="Thể bệnh của đợt mới"]')
            .value === "CAP",
      );
      await page.goto("/doctor/patients");
      await search.fill("nguyen thi mai");
      await search.press("Enter");
      await page.getByText("BN-301", { exact: true }).waitFor();
      await page.goto("/doctor/notifications");
      const select = page.getByRole("combobox", { name: "Loại thông báo" });
      await select.selectOption("HE_THONG");
      await page.waitForURL("**/notifications?type=HE_THONG**");
      assert.deepEqual(errors, []);
      console.log("PASS", width, "menu, history, scoped search, selects");
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
