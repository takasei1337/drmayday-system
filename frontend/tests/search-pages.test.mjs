import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readSearchPages,
  filterAndRankEndToEnd,
} from "../src/utils/searchUtils.js";

test("Reconcile before slicing when the server caps page size", async () => {
  const batches = [
    [
      { id: 1, name: "Ánh Hà" },
      { id: 2, name: "Đặng Mai Hà" },
    ],
    [{ id: 3, name: "Đặng Hà" }],
  ];
  const all = await readSearchPages(
    async (page) => ({ items: batches[page - 1], total: 3 }),
    (row) => row.id,
    new AbortController().signal,
  );
  const ranked = filterAndRankEndToEnd(all, "dang ha", (r) => [r.name]);
  assert.deepEqual(
    ranked.map((r) => r.id),
    [3, 2],
  );
});

test("Abort between requested pages before displaying old results", async () => {
  const request = new AbortController();
  await assert.rejects(
    readSearchPages(
      async () => {
        request.abort();
        return { items: [{ id: 1 }], total: 2 };
      },
      (r) => r.id,
      request.signal,
    ),
    { name: "AbortError" },
  );
});
