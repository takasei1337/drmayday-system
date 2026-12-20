const { chromium } = require("playwright"),
  fs = require("fs"),
  out =
    require("node:path").resolve(
      __dirname,
      "../../../../docs/redesign/release",
    ) + "/";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  try {
    await Promise.all(
      Object.entries({
        patient: [
          "Bệnh nhân",
          "",
          "/records",
          "/records/1042",
          "/records/1042?tab=uas7",
          "/records/1042?tab=uct",
          "/records/1042?tab=lesions",
          "/profile",
          "/notifications",
          "/screening",
          "/screening?mode=new",
        ],
        doctor: [
          "Bác sĩ",
          "",
          "/patients",
          "/patients/301",
          "/history?recordId=1042",
          "/overview?recordId=1042",
          "/lesions?recordId=1042",
          "/prescriptions?recordId=1042",
          "/lab-requests?recordId=1042",
          "/notifications",
        ],
        admin: [
          "Quản trị",
          "",
          "/records",
          "/users",
          "/records/1042",
          "/users/301",
          "/topology/branches/1",
          "/topology/departments/1",
          "/topology/rooms/1",
          "/form-builder",
          "/topology",
          "/notifications",
        ],
        public: [
          "",
          "/login",
          "/emergency-triage",
          "/register",
          "/forgot-password",
          "/design-system",
          "/not-found-test",
        ],
      }).map(async ([role, [name, ...routes]]) => {
        const p = await b.newPage({
          baseURL: process.env.BASE_URL || "http://localhost:3012",
          reducedMotion: "reduce",
        });
        p.on("console", (m) => {
          if (["error", "warning"].includes(m.type()))
            console.log(role, m.text().slice(0, 135));
        });
        p.on("pageerror", (e) => {
          console.error(e.message);
          process.exitCode = 1;
        });
        p.setDefaultTimeout(10000);
        console.log("start", role);
        if (name) {
          await p.goto("/login");
          await p.getByRole("button", { name, exact: true }).click();
          await p.waitForURL("**/" + role);
        }
        let report = [];
        for (let r of routes) {
          await p.goto((name ? "/" + role : "") + r);
          await p.waitForTimeout(850);
          for (let width of [1440, 1024, 768, 390, 320]) {
            await p.setViewportSize({ width, height: 900 });
            await p.waitForTimeout(250);
            let id = role + r.replace(/[/?=]/g, "-") + "-" + width;
            if ([390, 1440].includes(width))
              await p.screenshot({ path: out + id + ".png" });
            let stats = await p.evaluate(() => ({
              url: location.pathname,
              overflow: Math.max(
                document.documentElement.scrollWidth - innerWidth,
                ...[...document.querySelectorAll("main,.dm-bar-inner")].map(
                  (e) => e.scrollWidth - e.clientWidth,
                ),
              ),
              title: document.querySelector("h1")?.innerText,
              body: document.body.innerText.slice(0, 470),
            }));
            if (width === 1440 || stats.overflow)
              console.log(id, stats.title, stats.overflow);
            if ([1440, 390].includes(width)) {
              await p.addScriptTag({
                path: require.resolve("axe-core/axe.min.js"),
              });
              stats.issues = await p.evaluate(async () =>
                (
                  await axe.run({
                    runOnly: {
                      type: "tag",
                      values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                    },
                  })
                ).violations.map((v) => [
                  v.id,
                  v.nodes.length,
                  v.nodes[0].html.slice(0, 110),
                ]),
              );
            }
            if (!stats.title || stats.overflow || stats.issues?.length) {
              console.error(id, stats.issues);
              process.exitCode = 1;
            }
            report.push({ id, ...stats });
            fs.writeFileSync(
              out + role + ".json",
              JSON.stringify(report, null, 2),
            );
          }
        }
      }),
    );
  } finally {
    await b.close();
  }
})();
