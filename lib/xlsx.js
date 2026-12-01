// Minimal .xlsx reader (first sheet only). No dependencies.
const dec = new TextDecoder();

async function unzip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a valid .xlsx file.');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    files.set(name, { method, data: b.subarray(start, start + size) });
    p += 46 + nameLen + extra + comment;
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    if (f.method === 0) return dec.decode(f.data);
    const stream = new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
}

const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    : named[e] ?? m)
  .replace(/_x([0-9A-F]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));

// Elements may carry a namespace prefix (<x:row>) depending on the program that saved the file.
const all = (xml, tag) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${tag}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, 'g'))]
  .map((m) => ({ attrs: m[1], body: m[2] ?? '' }));
const attr = (attrs, name) => { const m = attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unxml(m[1]) : null; };
const textOf = (xml) => all(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't').map((t) => unxml(t.body)).join('');
const colIndex = (ref) => [...ref.match(/^[A-Z]+/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Returns { rows: [[cell, ...], ...], date1904 }. Numeric cells are numbers, others strings. */
export async function readXlsx(arrayBuffer) {
  const read = await unzip(arrayBuffer);
  const workbook = await read('xl/workbook.xml');
  if (!workbook) throw new Error('This is not a valid .xlsx file.');
  const date1904 = /date1904="(1|true)"/.test(workbook);
  const first = all(workbook, 'sheet')[0];
  const rid = first && attr(first.attrs, 'r:id');
  const rels = (await read('xl/_rels/workbook.xml.rels')) ?? '';
  const rel = all(rels, 'Relationship').find((r) => attr(r.attrs, 'Id') === rid);
  let path = rel ? attr(rel.attrs, 'Target') : 'worksheets/sheet1.xml';
  path = path.startsWith('/') ? path.slice(1) : 'xl/' + path;
  const sheet = await read(path);
  if (!sheet) throw new Error('Could not read the first sheet.');
  const shared = all((await read('xl/sharedStrings.xml')) ?? '', 'si').map((s) => textOf(s.body));

  const rows = [];
  all(sheet, 'row').forEach((row, i) => {
    const r = Number(attr(row.attrs, 'r') ?? i + 1) - 1;
    const cells = [];
    all(row.body, 'c').forEach((c, j) => {
      const ref = attr(c.attrs, 'r'), type = attr(c.attrs, 't');
      const raw = all(c.body, 'v')[0]?.body;
      let value = '';
      if (type === 'inlineStr') value = textOf(c.body);
      else if (raw === undefined) value = '';
      else if (type === 's') value = shared[Number(raw)] ?? '';
      else if (type === 'str' || type === 'd' || type === 'e' || type === 'b') value = unxml(raw);
      else value = Number(raw);
      cells[ref ? colIndex(ref) : j] = value;
    });
    rows[r] = cells;
  });
  return { rows: Array.from(rows, (r) => r ?? []), date1904 };
}
