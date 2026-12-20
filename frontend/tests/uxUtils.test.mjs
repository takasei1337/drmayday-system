import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSearchText,
  normalizeCompactCode,
  matchEndToEndSearch,
  filterAndRankEndToEnd,
  getSearchHistory,
  saveSearchHistory,
  removeSearchHistoryItem,
  clearSearchHistory,
} from "../src/utils/searchUtils.js";
import {
  evaluatePasswordRules,
  validateVietnamesePhone,
} from "../src/utils/validationUtils.js";
import { buildPageItems } from "../src/utils/paginationUtils.js";

test("normalizeSearchText and normalizeCompactCode strip Vietnamese diacritics and punctuation", () => {
  assert.equal(normalizeSearchText("  Đỗ Thị Phương Thảo  "), "do thi phuong thao");
  assert.equal(normalizeCompactCode("HS-2026.012"), "hs2026012");
  assert.equal(normalizeCompactCode("0987 654 321"), "0987654321");
});

test("matchEndToEndSearch scores exact, dual-end boundary, prefix, suffix (last 4 digits), and diacritic-insensitive matches", () => {
  const exact = matchEndToEndSearch(["HS-2026-012", "Nguyễn Văn An"], "HS2026012");
  assert.equal(exact.matched, true);
  assert.equal(exact.matchType, "exact");
  assert.equal(exact.score, 100);

  const dualEnd = matchEndToEndSearch(["HS-2026-012", "Nguyễn Văn An"], "HS*012");
  assert.equal(dualEnd.matched, true);
  assert.equal(dualEnd.matchType, "both_ends");
  assert.equal(dualEnd.score, 92);

  const prefix = matchEndToEndSearch(["HS-2026-012", "0987654321"], "0987");
  assert.equal(prefix.matched, true);
  assert.equal(prefix.matchType, "prefix");
  assert.equal(prefix.score, 85);

  const suffix = matchEndToEndSearch(["HS-2026-012", "0987654321"], "4321");
  assert.equal(suffix.matched, true);
  assert.equal(suffix.matchType, "suffix");
  assert.equal(suffix.score, 80);

  const noDiacritic = matchEndToEndSearch(["Trần Thị Điệp"], "tran thi diep");
  assert.equal(noDiacritic.matched, true);
  assert.equal(noDiacritic.score, 100);

  const miss = matchEndToEndSearch(["Nguyễn Văn An", "0912345678"], "9999");
  assert.equal(miss.matched, false);
  assert.equal(miss.score, 0);
});

test("filterAndRankEndToEnd ranks exact and prefix/suffix hits ahead of partial substrings", () => {
  const rows = [
    { id: 1, code: "HS-9004321", name: "Lê Minh", phone: "0901112222" },
    { id: 2, code: "HS-0001000", name: "Nguyễn 4321", phone: "0912345678" },
    { id: 3, code: "4321", name: "Phạm Bình", phone: "0988004321" },
  ];
  const ranked = filterAndRankEndToEnd(rows, "4321", (r) => [r.code, r.name, r.phone]);
  assert.deepEqual(
    ranked.map((r) => r.id),
    [3, 1, 2]
  );
});

test("scoped search history saves deduplicated recent entries and supports single-item delete and clear", () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  assert.deepEqual(getSearchHistory("doctor_queue", mockStorage), []);
  saveSearchHistory("doctor_queue", "4321", 6, mockStorage);
  saveSearchHistory("doctor_queue", "Nguyen An", 6, mockStorage);
  saveSearchHistory("doctor_queue", "4321", 6, mockStorage);
  assert.deepEqual(getSearchHistory("doctor_queue", mockStorage), ["4321", "Nguyen An"]);

  removeSearchHistoryItem("doctor_queue", "4321", mockStorage);
  assert.deepEqual(getSearchHistory("doctor_queue", mockStorage), ["Nguyen An"]);

  clearSearchHistory("doctor_queue", mockStorage);
  assert.deepEqual(getSearchHistory("doctor_queue", mockStorage), []);
});

test("evaluatePasswordRules transitions strength and rule checks accurately", () => {
  const empty = evaluatePasswordRules("", "");
  assert.equal(empty.isValid, false);
  assert.equal(empty.strength, "empty");

  const weak = evaluatePasswordRules("abc", "abc");
  assert.equal(weak.isValid, false);
  assert.equal(weak.strength, "weak");

  const fair = evaluatePasswordRules("Abc1", "Abc1");
  assert.equal(fair.isValid, false);
  assert.equal(fair.strength, "fair");

  const good = evaluatePasswordRules("Mayday12", "Mayday12");
  assert.equal(good.isValid, true);
  assert.equal(good.strength, "good");
  assert.equal(good.confirmChecked, true);
  assert.equal(good.confirmMatches, true);

  const strongMismatch = evaluatePasswordRules("Mayday@123", "Mayday@999");
  assert.equal(strongMismatch.isValid, true);
  assert.equal(strongMismatch.strength, "strong");
  assert.equal(strongMismatch.confirmChecked, true);
  assert.equal(strongMismatch.confirmMatches, false);
});

test("validateVietnamesePhone validates 10-digit carrier prefixes and reports live states", () => {
  assert.equal(validateVietnamesePhone("").state, "empty");
  assert.equal(validateVietnamesePhone("").isValid, false);
  assert.equal(validateVietnamesePhone("").message, "Vui lòng nhập số điện thoại.");

  assert.equal(validateVietnamesePhone("098abc").state, "invalid");
  assert.equal(validateVietnamesePhone("098abc").message, "Số điện thoại không hợp lệ.");
  assert.equal(validateVietnamesePhone("098765").state, "incomplete");
  assert.equal(validateVietnamesePhone("098765").message, "Số điện thoại không hợp lệ.");
  assert.equal(validateVietnamesePhone("0123456789").state, "invalid");
  assert.equal(validateVietnamesePhone("0123456789").message, "Số điện thoại không hợp lệ.");

  const ok = validateVietnamesePhone("0987 654 321");
  assert.equal(ok.isValid, true);
  assert.equal(ok.state, "valid");
  assert.equal(ok.normalized, "0987654321");

  assert.equal(validateVietnamesePhone("0355123456").isValid, true);
});

test("buildPageItems renders compact ellipsis ranges when total pages exceed window", () => {
  assert.deepEqual(buildPageItems(1, 0), []);
  assert.deepEqual(buildPageItems(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildPageItems(2, 11), [1, 2, 3, 4, 5, "ellipsis-end", 11]);
  assert.deepEqual(buildPageItems(6, 11), [1, "ellipsis-start", 4, 5, 6, 7, 8, "ellipsis-end", 11]);
  assert.deepEqual(buildPageItems(10, 11), [1, "ellipsis-start", 7, 8, 9, 10, 11]);
});

test("recent searches use tab storage and are cleared on sign-out without clearing unrelated keys", async () => {
  const { forgetSearchHistory } = await import("../src/utils/searchUtils.js");
  const memory = () => ({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  });
  const previous = ["localStorage", "sessionStorage"].map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const persistent = memory(), tab = memory();
  try {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: persistent });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: tab });
    persistent.setItem("theme", "light");
    saveSearchHistory("doctor_queue", "Test", 6);
    assert.deepEqual(getSearchHistory("doctor_queue", persistent), []);
    assert.deepEqual(getSearchHistory("doctor_queue", tab), ["Test"]);
    saveSearchHistory("admin_users", "Old search", 6, persistent);
    forgetSearchHistory();
    assert.deepEqual(getSearchHistory("doctor_queue", tab), []);
    assert.deepEqual(getSearchHistory("admin_users", persistent), []);
    assert.equal(persistent.getItem("theme"), "light");
  } finally {
    ["localStorage", "sessionStorage"].forEach((key, i) => {
      if (previous[i]) Object.defineProperty(globalThis, key, previous[i]);
      else delete globalThis[key];
    });
  }
});
