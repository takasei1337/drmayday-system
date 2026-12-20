import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import {
  radii,
  layout,
  spacing,
  typography,
  control,
  rhythm,
  colors,
} from "../src/core/design-system/tokens.js";

const rootDesignSystem = new URL("../../../design-system/", import.meta.url);
const frontendBridge = new URL("../src/core/design-system/", import.meta.url);
const css = readFileSync(new URL("tokens.css", rootDesignSystem), "utf8");
const bridgeCss = readFileSync(
  new URL("uber-base-tokens.css", frontendBridge),
  "utf8",
);

const value = (token) => {
  const m = css.match(new RegExp("(?:^|\\s)" + token + ":\\s*([^;]+);", "m"));
  assert.ok(m, token);
  return m[1].trim();
};

test("Frontend design system bridges directly to root /design-system tokens", () => {
  assert.match(bridgeCss, /design-system\/tokens\.css/);
  for (const k of ["button", "input", "card", "modal", "badge", "popover"]) {
    assert.equal(radii[k], value("--radius-" + k), k);
  }
  for (const [k, token] of Object.entries({
    sidebarWidth: "sidebar-width",
    topbarHeight: "topbar-height",
    contentInset: "content-inset",
    maxContentWidth: "max-width",
  })) {
    assert.equal(layout[k] + "px", value("--layout-" + token));
  }
  assert.equal(typography.scale.label.size, value("--font-size-label"));
  assert.equal(typography.scale.label.lineHeight, value("--line-height-label"));
  for (const k of ["sm", "md", "lg"])
    assert.equal(control[k], value("--ds-control-" + k));
  assert.equal(
    control.border.toUpperCase(),
    value("--ds-control-border").toUpperCase(),
  );
  for (const k of [
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "8",
    "10",
    "12",
    "14",
    "16",
  ]) {
    assert.equal(spacing[k], value("--spacing-" + k));
  }
  assert.equal(
    colors.roles.bgPage.toUpperCase(),
    value("--color-bg-page").toUpperCase(),
  );
  assert.equal(
    colors.roles.textMuted.toUpperCase(),
    value("--color-text-muted").toUpperCase(),
  );
  const map = {
    fieldGap: "field-gap",
    formGap: "form-gap",
    groupGap: "group-gap",
    sectionGap: "section-gap",
    cardPadding: "card-padding",
    dialogPadding: "dialog-padding",
    toolbarGap: "toolbar-gap",
  };
  for (const [k, token] of Object.entries(map)) {
    const reference = value("--ds-" + token).match(/^var\((--[^)]+)\)$/);
    assert.ok(reference, token);
    assert.equal(rhythm[k], value(reference[1]));
  }
});

test("Styles imported once, shared UI no longer dynamically injects styles", () => {
  const index = readFileSync(
    new URL("../src/index.css", import.meta.url),
    "utf8",
  );
  assert.equal(index.trim(), '@import "./ds2/foundation.css";');
  const ds = new URL("../src/ds2/", import.meta.url);
  const foundation = readFileSync(new URL("foundation.css", ds), "utf8");
  assert.equal(foundation.match(/design-system\/v2\/tokens.css/g)?.length, 1);
  for (const ui of [ds, new URL("../src/components/ui/", import.meta.url)]) {
    for (const f of readdirSync(ui).filter((f) => f.endsWith(".jsx"))) {
      const s = readFileSync(new URL(f, ui), "utf8");
      assert.doesNotMatch(
        s,
        /inject\w+Styles\(\)|document\.createElement\(['"]style['"]\)/,
        f,
      );
    }
    assert.match(
      readFileSync(new URL(ui === ds ? "data.jsx" : "index.js", ui), "utf8"),
      /FilterPanel/,
    );
  }
  assert.match(
    readFileSync(new URL("data.css", ds), "utf8"),
    /\.v2-search form:focus-within/,
  );
});
