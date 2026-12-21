/**
 * Search & Reconciliation Utilities (Tìm kiếm đối soát đầu cuối & Lịch sử tìm kiếm)
 * Supports Vietnamese diacritic-insensitive normalization, exact/prefix/suffix/boundary
 * reconciliation across IDs, phones, BHYT numbers, names, and scoped tab history.
 */

const HISTORY_PREFIX = 'drmayday_search_history_v1:';

/**
 * Normalize Vietnamese text for diacritic-insensitive comparison.
 */
export function normalizeSearchText(value) {
  if (value == null) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compact alphanumeric key for code/phone matching (strips spaces, dashes, dots).
 */
export function normalizeCompactCode(value) {
  return normalizeSearchText(value).replace(/[\s\-_./()]/g, '');
}

/**
 * End-to-End Reconciliation Search (Tìm kiếm đối soát đầu cuối):
 * Evaluates a candidate field list against a query and scores exact match,
 * prefix (start of string/token), suffix (end of phone/record ID), dual-end boundary
 * (e.g. "HS 012" matching start + end, or wildcard "*"), and token-AND containment.
 *
 * @param {Array<string|number>} itemFields
 * @param {string} rawQuery
 * @returns {{ matched: boolean, score: number, matchType: 'exact'|'prefix'|'suffix'|'both_ends'|'contains'|'none' }}
 */
export function matchEndToEndSearch(itemFields, rawQuery) {
  const query = normalizeSearchText(rawQuery);
  if (!query) return { matched: true, score: 1, matchType: 'none' };

  const compactQuery = normalizeCompactCode(rawQuery);
  const fields = (Array.isArray(itemFields) ? itemFields : [itemFields])
    .filter((f) => f != null && String(f).trim() !== '')
    .map((f) => ({
      norm: normalizeSearchText(f),
      compact: normalizeCompactCode(f),
    }));

  if (fields.length === 0) {
    return { matched: false, score: 0, matchType: 'none' };
  }

  let bestScore = 0;
  let bestType = 'none';

  // Wildcard / boundary pattern like "HS...012" or "HS*012"
  const wildcardParts = query.includes('...')
    ? query.split('...').map((p) => p.trim()).filter(Boolean)
    : query.includes('*')
      ? query.split('*').map((p) => p.trim()).filter(Boolean)
      : null;

  const allowCompactCrossWord = /\d/.test(compactQuery);

  for (const field of fields) {
    if (!field.norm) continue;
    const useCompact = allowCompactCrossWord || !field.norm.includes(' ');

    // 1. Exact match (score 100)
    if (field.norm === query || (compactQuery && useCompact && field.compact === compactQuery)) {
      return { matched: true, score: 100, matchType: 'exact' };
    }

    // 2. Wildcard / explicit boundary match (starts with first part AND ends with last part)
    if (wildcardParts && wildcardParts.length >= 2) {
      const startPart = normalizeCompactCode(wildcardParts[0]);
      const endPart = normalizeCompactCode(wildcardParts[wildcardParts.length - 1]);
      if (
        startPart &&
        endPart &&
        field.compact.startsWith(startPart) &&
        field.compact.endsWith(endPart)
      ) {
        if (92 > bestScore) {
          bestScore = 92;
          bestType = 'both_ends';
        }
      }
    }

    // 3. Prefix match (head match — score 85)
    if (field.norm.startsWith(query) || (compactQuery && useCompact && field.compact.startsWith(compactQuery))) {
      if (85 > bestScore) {
        bestScore = 85;
        bestType = 'prefix';
      }
    }

    // 4. Suffix match (tail match — e.g. last 4 digits of phone/code, score 80)
    if (field.norm.endsWith(query) || (compactQuery && useCompact && field.compact.endsWith(compactQuery))) {
      if (80 > bestScore) {
        bestScore = 80;
        bestType = 'suffix';
      }
    }

    // 5. Substring match (score 55)
    if (field.norm.includes(query) || (compactQuery && useCompact && field.compact.includes(compactQuery))) {
      if (55 > bestScore) {
        bestScore = 55;
        bestType = 'contains';
      }
    }
  }

  // 6. Multi-token end-to-end across combined fields (e.g. "0900" + "001" or "Nguyen" + "123")
  const tokens = query.split(' ').filter(Boolean);
  if (tokens.length >= 2) {
    const combinedNorm = fields.map((f) => f.norm).join(' ');
    const combinedCompact = fields.map((f) => f.compact).join(' ');
    const allTokensPresent = tokens.every((tk) => {
      const ct = normalizeCompactCode(tk);
      return combinedNorm.includes(tk) || (ct && combinedCompact.includes(ct));
    });

    if (allTokensPresent) {
      const firstToken = normalizeCompactCode(tokens[0]);
      const lastToken = normalizeCompactCode(tokens[tokens.length - 1]);
      const dualEndHit = fields.some(
        (f) => f.compact.startsWith(firstToken) && f.compact.endsWith(lastToken)
      );
      const tokenScore = dualEndHit ? 78 : 65;
      const tokenType = dualEndHit ? 'both_ends' : 'contains';
      if (tokenScore > bestScore) {
        bestScore = tokenScore;
        bestType = tokenType;
      }
    }
  }

  return {
    matched: bestScore > 0,
    score: bestScore,
    matchType: bestType,
  };
}

/**
 * Filter & sort an item list by end-to-end reconciliation relevance.
 */
export function filterAndRankEndToEnd(items, rawQuery, extractFieldsFn) {
  if (!Array.isArray(items)) return [];
  const query = normalizeSearchText(rawQuery);
  if (!query) return items;

  const scored = [];
  items.forEach((item, index) => {
    const fields = extractFieldsFn ? extractFieldsFn(item) : Object.values(item || {});
    const res = matchEndToEndSearch(fields, rawQuery);
    if (res.matched) {
      scored.push({ item, score: res.score, index });
    }
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  return scored.map((entry) => entry.item);
}

// Searches may contain patient identifiers. Keep recent queries in this tab only.
function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

export function forgetSearchHistory() {
  for (const key of ['localStorage', 'sessionStorage']) {
    try {
      const store = globalThis[key];
      if (!store) continue;
      for (const name of Object.keys(store)) {
        if (name.startsWith(HISTORY_PREFIX)) store.removeItem(name);
      }
    } catch {
      // Browser storage can be blocked.
    }
  }
}

export function getSearchHistory(scope = 'global', customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    const raw = store.getItem(`${HISTORY_PREFIX}${scope}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim() !== '') : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(scope = 'global', query, maxItems = 12, customStorage) {
  const clean = String(query || '').trim();
  if (!clean) return getSearchHistory(scope, customStorage);
  const store = getStorage(customStorage);
  if (!store) return [clean];

  const current = getSearchHistory(scope, customStorage);
  const normClean = normalizeSearchText(clean);
  const next = [
    clean,
    ...current.filter((item) => normalizeSearchText(item) !== normClean),
  ].slice(0, maxItems);

  try {
    store.setItem(`${HISTORY_PREFIX}${scope}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeSearchHistoryItem(scope = 'global', query, customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  const normTarget = normalizeSearchText(query);
  const next = getSearchHistory(scope, customStorage).filter(
    (item) => normalizeSearchText(item) !== normTarget
  );
  try {
    store.setItem(`${HISTORY_PREFIX}${scope}`, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function clearSearchHistory(scope = 'global', customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    store.removeItem(`${HISTORY_PREFIX}${scope}`);
  } catch {
    // Ignore
  }
  return [];
}

// Some list endpoints expose pagination only. Rank before slicing so a match on
// a later page remains discoverable. Never reuse results across role sessions.
export async function readSearchPages(load, key, signal) {
  const rows = new Map();
  const size = 100;
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const {items, total} = await load(page, size);
    signal.throwIfAborted();
    const previous = rows.size;
    for (const item of items) rows.set(key(item), item);
    if (!items.length || rows.size === previous) break;
    // A service may cap a requested 100 rows at a smaller page size.
    // When no total is supplied the adapter falls back to items.length.
    if (total > items.length ? rows.size >= total : items.length < size) break;
  }
  return [...rows.values()];
}
