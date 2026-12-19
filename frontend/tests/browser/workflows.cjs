const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  let failures = 0;
  try {
    for (const width of [1440, 390])
      await Promise.all(
        ["patient", "doctor", "admin"].map(async (role, i) => {
          const p = await browser.newPage({
            baseURL: process.env.BASE_URL || "http://localhost:3000",
            viewport: { width, height: 860 },
            hasTouch: width === 390,
          });
          p.setDefaultTimeout(5500);
          let step = "login";
          const button = (name) => p.getByRole("button", { name, exact: true }),
            tap = (loc) => (width === 390 ? loc.tap() : loc.click());
          try {
            await p.goto("/login");
            await p.getByText("Dùng thử theo vai trò").waitFor();
            await tap(button(["Bệnh nhân", "Bác sĩ", "Quản trị"][i]));
            await p.waitForURL("**/" + role);
            step = "navigation";
            await p.locator(".dm-stage main h1").first().waitFor();
            if (width === 390 && i === 2) {
              await tap(button("Mở menu"));
              await p.keyboard.press("Escape");
              assert.equal(
                await p.evaluate(() =>
                  document.activeElement.getAttribute("aria-label"),
                ),
                "Mở menu",
              );
              await tap(button("Mở menu"));
            }
            const nav = p.locator(".dm-nav-link:visible");
            assert.equal(await nav.count(), [3, 2, 5][i]);
            await tap(nav.nth(1));
            await p.waitForURL(
              "**/" + role + ["/records", "/patients", "/records"][i],
            );
            step = "notifications";
            await tap(p.locator(".dm-bell"));
            await p.waitForURL("**/notifications");
            await p.locator('button[aria-label^="Xóa "]').first().waitFor();
            await tap(p.getByRole("tab", { name: "Chưa đọc" }));
            await p.waitForTimeout(450);
            await tap(p.locator('button[aria-label^="Xóa "]').first());
            await p.getByRole("dialog").waitFor();
            await tap(button("Hủy"));
            if (i === 0) {
              step = "entry from reminder";
              await tap(
                p.getByText("Nhật ký triệu chứng hôm nay", { exact: true }),
              );
              await p.waitForURL("**/records/1042?tab=uas7**");
              await tap(p.locator(".dm-crumb:visible a"));
              await p.waitForURL("**/notifications?unread=1");
            }
            step = "mark read";
            await tap(button("Đánh dấu tất cả đã đọc"));
            await p.getByText(/Không có thông báo phù hợp/).waitFor();
            assert.equal(await p.locator(".dm-bell small").count(), 0);
            step = "account";
            await tap(p.locator(".dm-user"));
            await tap(button("Đổi mật khẩu"));
            await p.getByRole("dialog").waitFor();
            await p.keyboard.press("Escape");
            await p.getByRole("dialog").waitFor({ state: "hidden" });
            step = "triage";
            assert.equal(await p.locator(".dm-urgent").count(), role === "patient" ? 1 : 0);
            if (role === "patient") {
              await tap(p.locator(".dm-urgent"));
              await p.waitForURL("**/emergency-triage");
              await p.locator("h1").first().waitFor();
              await p.goBack();
              await p.locator(".dm-user").waitFor();
            }
            step = "sign out";
            await tap(p.locator(".dm-user"));
            await tap(button("Đăng xuất"));
            await p.waitForURL("**/login");
            console.log("PASS", width, role);
          } catch (e) {
            failures++;
            console.log(
              "FAIL",
              width,
              role,
              step,
              e.message.slice(0, 260),
              p.url(),
            );
            await p.screenshot({
              path: __dirname + "/fail-" + role + width + ".png",
            });
          } finally {
            await p.close();
          }
        }),
      );
  } finally {
    await browser.close();
    process.exitCode = failures ? 1 : 0;
  }
})();
