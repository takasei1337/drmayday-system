// Run against the local Vite mock preview. Each test has its own browser storage.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function check(browser, width, admin) {
  const p = await browser.newPage({
    baseURL: process.env.BASE_URL || "http://localhost:3012",
    viewport: { width, height: 900 },
    hasTouch: width < 500,
  });
  const role = admin ? "admin" : "doctor";
  const path = admin ? "/admin/records" : "/doctor/patients";
  const scope =
    "drmayday_search_history_v1:" +
    (admin ? "admin_records" : "doctor_patients");
  const click = (loc) => (width < 500 ? loc.tap() : loc.click());
  const button = (name) => p.getByRole("button", { name, exact: true });
  const history = () =>
    p.evaluate((k) => JSON.parse(sessionStorage.getItem(k) || "[]"), scope);
  p.setDefaultTimeout(6000);
  try {
    await p.goto("/login");
    await p.getByText("Dùng thử theo vai trò").waitFor();
    await click(button(admin ? "Quản trị" : "Bác sĩ"));
    await p.waitForURL("**/" + role);
    await p.evaluate(() => {
      const key = "drmayday_fe_mock_state_v3";
      const state = JSON.parse(sessionStorage.getItem(key));
      for (let i = 0; i < 105; i++) {
        const name = i === 104 ? "Đỗ Thu Hà" : "Kiểm thử " + i;
        const phone =
          i === 104 ? "0999997631" : "0900000" + String(i).padStart(3, "0");
        state.users.push({
          user_id: 7000 + i,
          full_name: name,
          phone,
          role_id: 4,
        });
        state.medicalRecords.push({
          medical_record_id: 8000 + i,
          patient_id: 7000 + i,
          patient_name: name,
          phone,
          status: "pending",
        });
      }
      sessionStorage.setItem(key, JSON.stringify(state));
    });
    await p.goto(path);
    const input = p.locator("main input[type=search]").first();
    const row = p.locator("tbody tr").filter({ hasText: "Đỗ Thu Hà" });
    await input.fill("do thu ha");
    await row.first().waitFor();
    await p.waitForFunction(
      (k) => JSON.parse(sessionStorage.getItem(k) || "[]")[0] === "do thu ha",
      scope,
    );
    assert.equal(await p.evaluate((k) => localStorage.getItem(k), scope), null);
    await input.fill("7631");
    await input.press("Enter");
    await row.first().waitFor();
    const code = admin ? "HS*104" : "BN*104";
    await input.fill(code);
    await input.press("Enter");
    await p.waitForTimeout(550);
    await row.first().waitFor();
    assert.deepEqual(await history(), [code, "7631", "do thu ha"]);
    assert.equal(await button("Lịch sử tìm kiếm").count(), 0);
    await click(input);
    assert.deepEqual(await p.locator("[data-recent]").allTextContents(), [code, "7631", "do thu ha"]);
    await input.press("Escape");
    await input.fill("Đỗ");
    await p.locator("[data-recent]").first().waitFor();
    assert.deepEqual(await p.locator("[data-recent]").allTextContents(), ["do thu ha"]);
    if (width === 1440) {
      await p.keyboard.press("ArrowDown");
      await p.keyboard.press("Enter");
    } else await click(button("do thu ha"));
    await p.waitForFunction(
      () =>
        document.querySelector("main input[type=search]")?.value ===
        "do thu ha",
    );
    await click(input);
    await click(button('Xóa "7631" khỏi lịch sử'));
    assert.deepEqual(await history(), ["do thu ha", code]);
    await click(button("Xóa tất cả lịch sử tìm kiếm"));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(1050);
    assert.deepEqual(await history(), []);
    await input.fill("Đỗ Thu Hà");
    await input.press("Enter");
    await click(p.locator(".dm-user"));
    await click(button("Đăng xuất"));
    await p.waitForURL("**/login");
    assert.deepEqual(await history(), []);
    await click(button(admin ? "Bác sĩ" : "Quản trị"));
    await p.waitForURL(admin ? "**/doctor" : "**/admin");
    await p.goto(admin ? "/doctor/patients" : "/admin/records");
    await click(input);
    await p.getByText("Chưa có tìm kiếm gần đây.").waitFor();
    assert.deepEqual(await history(), []);
    console.log("PASS", role, width);
  } finally {
    await p.close();
  }
}
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const results = await Promise.allSettled(
      [390, 1440].flatMap((width) =>
        [true, false].map((admin) => check(browser, width, admin)),
      ),
    );
    for (const result of results)
      if (result.status === "rejected") {
        console.error(result.reason);
        process.exitCode = 1;
      }
  } finally {
    await browser.close();
  }
})();
