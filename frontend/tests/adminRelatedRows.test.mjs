import test from "node:test";
import assert from "node:assert/strict";
import { relatedRows } from "../src/pages/admin/relatedRows.js";

test("unit details include later pages and filter each page by unit", async () => {
  const source = Array.from({length: 207}, (_, id) => ({ id, room_id: id % 100 }));
  const rows = await relatedRows(
    async ({page, limit}) => ({ items: source.slice((page - 1) * limit, page * limit), total: source.length }),
    row => row.room_id === 2
  );
  assert.deepEqual(rows.map(row => row.id), [2, 102, 202]);
});

test("stop when the next page is empty after a count changes", async () => {
  let calls = 0;
  const rows = await relatedRows(async () => {
    calls++;
    return { items: [], total: 100 };
  }, () => true);
  assert.equal(calls, 1);
  assert.deepEqual(rows, []);
});

test("a failed page must not produce an incomplete count", async () => {
  await assert.rejects(relatedRows(async ({page}) => {
    if (page === 2) throw new Error("Unavailable");
    return { items: [1], total: 2 };
  }, () => true), /Unavailable/);
});
