import test from "node:test";
import assert from "node:assert/strict";
import { patientWeek } from "../src/pages/patient/patientWeek.js";

const today = new Date(2026, 0, 2);
const row = (date, score, id) => ({ score_date: date, daily_score: score, medical_record_id: id });

test("dashboard keeps a recorded zero and leaves missing days blank in the selected record", () => {
  const week = patientWeek([
    row("2025-12-26", 1, 11), row("2025-12-27", "0", "11"), row("2025-12-27", 4, 12),
    row("2025-12-28", 2), row("2025-12-29", null, 11), row("2025-12-30", 7, 11),
    row("2026-01-01T12:00:00", 4, 11), row("2026-01-03", 2, 11),
  ], 11, today);
  assert.equal(week.days[0].date, "2025-12-27");
  assert.deepEqual(week.days.map(d => d.score), [0, null, null, null, null, 4, null]);
  assert.equal(week.count, 2);
  assert.equal(week.total, null);
});

test("dashboard totals only complete weeks and counts each date once", () => {
  const rows = patientWeek([], 11, today).days.map(({ date }) => row(date, 0, 11));
  assert.equal(patientWeek([...rows, rows[0]], 11, today).total, 0);
  assert.equal(patientWeek(rows.map(r => ({ ...r, daily_score: 6 })), 11, today).total, 42);
});
