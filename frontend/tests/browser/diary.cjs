const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (let width of [390, 1440]) {
      const p = await b.newPage({
        baseURL: process.env.BASE_URL || "http://localhost:3000",
        viewport: { width, height: 844 },
        hasTouch: width === 390,
      });
      p.setDefaultTimeout(5500);
      const click = (loc) => (width === 390 ? loc.tap() : loc.click());
      await p.goto("/login");
      await p.getByText("Dùng thử theo vai trò").waitFor();
      await click(p.getByRole("button", { name: "Bệnh nhân", exact: true }));
      await p.getByText("Đã ghi 6/7 ngày.").waitFor();
      await click(p.getByText("Mở nhật ký", { exact: true }));
      for (const name of ["hss", "iss"])
        await click(p.locator("input[name=" + name + "]").first());
      await click(p.getByRole("button", { name: "Lưu kết quả" }));
      await p.getByText("Đã ghi ngày này", { exact: true }).waitFor();
      await p.reload();
      await p.getByText("Đã ghi ngày này", { exact: true }).waitFor();
      await click(p.locator(".dm-crumb:visible a"));
      await p.getByText("Đã ghi 0/6 điểm UAS").waitFor();
      assert.match(await p.locator("main").innerText(), /21\/42/);
      console.log(width, "PASS 0, reload, 21/42");
      await click(p.locator(".dm-urgent"));
      await click(p.getByRole("button", { name: "Có", exact: true }).first());
      await p.locator('a[href="tel:115"]:visible').first().waitFor();
      console.log(width, "PASS emergency link");
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
