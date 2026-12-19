// A detail panel can match rows on later pages. Keep only rows for this entity.
export async function relatedRows(loadPage, matches) {
  const rows = [];
  let loaded = 0;
  for (let page = 1; ; page++) {
    const { items, total } = await loadPage({ page, limit: 100 });
    rows.push(...items.filter(matches));
    loaded += items.length;
    if (!items.length || loaded >= total) return rows;
  }
}
