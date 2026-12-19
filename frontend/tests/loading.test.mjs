import assert from "node:assert/strict";
import test from "node:test";
import { isBusy, subscribe, trackRequest } from "../src/ds2/activity.js";

test("Shared progress remains active until concurrent requests settle, including errors", async () => {
  const states = [];
  const unsubscribe = subscribe(() => states.push(isBusy()));
  let finish;
  const pending = trackRequest(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await assert.rejects(
    trackRequest(() => {
      throw new Error("failure");
    }),
  );
  assert.equal(isBusy(), true);
  finish();
  await pending;
  unsubscribe();
  assert.equal(isBusy(), false);
  assert.deepEqual(states, [true, true, true, false]);
});
