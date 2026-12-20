import { localDate } from "../../utils/tracking.js";

// Never attribute unscoped observations to the selected record.
export function patientWeek(rows, recordId, today = new Date()) {
  const scores = new Map();
  for (const row of rows) {
    if (!recordId || String(row.medical_record_id) !== String(recordId)) continue;
    const value = String(row.daily_score ?? "").trim();
    if (/^[0-6]$/.test(value)) scores.set(String(row.score_date).slice(0, 10), Number(value));
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - 6 + i);
    const key = localDate(date);
    return { date: key, score: scores.get(key) ?? null };
  });
  const count = days.filter(day => day.score !== null).length;
  const total = count === 7 ? days.reduce((sum, day) => sum + day.score, 0) : null;
  return { days, count, total };
}
