// Pure selection logic for the side panel.
export const isReady = (row) => row.problems.length === 0;

/** Stable identity of a post, used to remember what has already been filled. */
export function postKey(row) {
  const d = row.written;
  const source = [d ? [d.y, d.m, d.d, d.h, d.min].join('-') : '', row.imageName, row.text].join('|');
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36) + source.length.toString(36);
}

/** Ready posts numbered from..to. Order of the two numbers does not matter. */
export function selectRange(rows, from, to) {
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  const inRange = rows.filter((r) => r.n >= lo && r.n <= hi);
  return { picked: inRange.filter(isReady).map((r) => r.n), skipped: inRange.filter((r) => !isReady(r)).map((r) => r.n) };
}

export const nextUnfilled = (rows, filled, count) =>
  rows.filter((r) => isReady(r) && !filled.has(postKey(r))).slice(0, count).map((r) => r.n);

/** [1,2,3,5] -> "1-3, 5" */
export function describe(numbers) {
  const parts = [];
  for (const n of [...numbers].sort((a, b) => a - b)) {
    const last = parts.at(-1);
    if (last && n === last[1] + 1) last[1] = n; else parts.push([n, n]);
  }
  return parts.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
}
