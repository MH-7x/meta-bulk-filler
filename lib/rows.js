// Pure sheet logic: dates, image matching, validation.
export const MIN_LEAD_MINUTES = 20;

const valid = (y, m, d, h, min) => {
  const t = new Date(Date.UTC(y, m - 1, d, h, min));
  const ok = t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && h < 24 && min < 60;
  return ok ? { y, m, d, h, min } : null;
};

/** Excel serial number, or text "DD/MM/YYYY HH:MM". Wall-clock time, no time zone conversion. */
export function parseDate(value, date1904 = false) {
  if (typeof value === 'number') {
    if (!(value > 1)) return null;
    const minutes = Math.round((value + (date1904 ? 1462 : 0) - 25569) * 1440);
    const t = new Date(minutes * 60000);
    return valid(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes());
  }
  const m = String(value ?? '').trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i);
  if (!m) return null;
  let h = Number(m[4]);
  if (m[6]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[6][0].toLowerCase() === 'p' ? 12 : 0);
  }
  return valid(Number(m[3]), Number(m[2]), Number(m[1]), h, Number(m[5]));
}

export const DEFAULT_MAX_DAYS = 29;
const UAE_OFFSET_HOURS = 4;

/** Converts a UAE (UTC+4) wall-clock time into this computer's wall-clock time. */
export function uaeToLocal(d) {
  const t = new Date(Date.UTC(d.y, d.m - 1, d.d, d.h - UAE_OFFSET_HOURS, d.min));
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), h: t.getHours(), min: t.getMinutes() };
}

/** 'ok' | 'none' | 'past' | 'far' */
export function scheduleState(date, now = new Date(), maxDays = DEFAULT_MAX_DAYS) {
  if (!date) return 'none';
  const ahead = new Date(date.y, date.m - 1, date.d, date.h, date.min) - now;
  if (ahead < MIN_LEAD_MINUTES * 60000) return 'past';
  if (ahead > maxDays * 86400000) return 'far';
  return 'ok';
}

const pad = (n) => String(n).padStart(2, '0');
export const formatDate = (d) => `${pad(d.d)}/${pad(d.m)}/${d.y} ${pad(d.h)}:${pad(d.min)}`;

const norm = (s) => s.normalize('NFC').trim().toLowerCase();

/** Exact name first, then case-insensitive. Returns nothing when two files tie. */
export function matchImage(name, files) {
  for (const same of [(f) => f.name === name, (f) => norm(f.name) === norm(name)]) {
    let hits = files.filter(same);
    if (hits.length > 1) {
      // Prefer the file directly inside the chosen folder over copies in subfolders.
      const top = hits.filter((f) => (f.webkitRelativePath || '').split('/').length <= 2);
      if (top.length === 1) hits = top;
    }
    if (hits.length === 1) return { file: hits[0] };
    if (hits.length > 1) return { problem: `More than one image matches "${name}"` };
  }
  return { problem: `Image not found: "${name}"` };
}

const COLUMNS = { date: 'date', text: 'post content', imageName: 'image name' };

export function toRecords(rows) {
  const clean = (c) => String(c ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const at = rows.findIndex((r) => Object.values(COLUMNS).every((name) => r.map(clean).includes(name)));
  if (at < 0) throw new Error('The sheet needs the columns "Date", "Post Content" and "Image Name".');
  const header = rows[at].map(clean);
  const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, name]) => [k, header.indexOf(name)]));
  return rows.slice(at + 1)
    .map((r, i) => ({ sheetRow: at + i + 2, date: r[col.date] ?? '', text: r[col.text] ?? '', imageName: r[col.imageName] ?? '' }))
    .filter((r) => [r.date, r.text, r.imageName].some((v) => String(v).trim() !== ''));
}

export function buildRows(records, files, { now = new Date(), date1904 = false, maxDays = DEFAULT_MAX_DAYS, zone = 'local' } = {}) {
  return records.map((record, i) => {
    const written = parseDate(record.date, date1904);
    const date = written && zone === 'uae' ? uaeToLocal(written) : written;
    const text = String(record.text).replace(/\r\n?/g, '\n').trim();
    const imageName = String(record.imageName).trim();
    const problems = [];
    if (!text) problems.push('Post text is empty');
    let file;
    if (!imageName) problems.push('Image name is empty');
    else {
      const match = matchImage(imageName, files);
      file = match.file;
      if (match.problem) problems.push(match.problem);
    }
    const state = scheduleState(date, now, maxDays);
    if (state === 'none') problems.push('Date is missing or unreadable');
    if (state === 'past') problems.push('Date has passed or is too soon');
    if (state === 'far') problems.push(`More than ${maxDays} days ahead`);
    return { n: i + 1, sheetRow: record.sheetRow, written, date, text, imageName, file, state, problems };
  });
}
