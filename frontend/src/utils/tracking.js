export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}

export function weekScores(rows, today = new Date()) {
  const first = new Date(today);
  first.setDate(first.getDate() - 6);
  const start = localDate(first);
  const end = localDate(today);
  return rows.filter(row => row.score_date >= start && row.score_date <= end);
}

export function currentRecord(rows) {
  return rows.find(r => r.status === "in_progress") ||
    rows.find(r => r.status === "pending") || rows.find(r => r.status === "draft") || rows[0];
}
