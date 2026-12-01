import { readXlsx } from '../lib/xlsx.js';
import { toRecords, buildRows, scheduleState, formatDate, DEFAULT_MAX_DAYS } from '../lib/rows.js';
import { isReady, postKey, selectRange, nextUnfilled, describe } from '../lib/plan.js';

const $ = (id) => document.getElementById(id);
const PAGE = 'https://business.facebook.com/latest/bulk_post_composer';

let sheet = null, files = [], rows = [];
let selected = new Set(), filled = new Set(), notes = new Map(), thumbs = [];
let filter = 'all', busy = false, stopRequested = false, resume = null;
let settings = { zone: 'local', maxDays: DEFAULT_MAX_DAYS };

const show = (id, on = true) => { $(id).hidden = !on; };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'icon');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}
function report(message, bad = false) {
  $('result').textContent = message;
  $('result').classList.toggle('bad', bad);
  show('result', !!message);
  if (message) $('result').scrollIntoView({ block: 'nearest' });
}
function forgetResume() { resume = null; show('retry', false); show('confirm', false); show('idle', !busy); }

// ---------- preview ----------

const statusOf = (row) => notes.get(row.n)?.length ? 'fail'
  : filled.has(postKey(row)) ? 'filled' : isReady(row) ? 'ready' : 'issues';
const inFilter = (row, name) => name === 'all'
  || (name === 'ready' && statusOf(row) === 'ready')
  || (name === 'issues' && (!isReady(row) || statusOf(row) === 'fail'))
  || (name === 'filled' && filled.has(postKey(row)));

function postItem(row) {
  const li = el('li', 'post');
  li.id = `post-${row.n}`;
  const box = el('input');
  box.type = 'checkbox';
  box.setAttribute('aria-label', `Select post ${row.n}`);
  box.addEventListener('change', () => {
    box.checked ? selected.add(row.n) : selected.delete(row.n);
    forgetResume();
    update();
  });

  let thumb;
  if (row.file) {
    thumb = el('img', 'thumb');
    const url = URL.createObjectURL(row.file);
    thumbs.push(url);
    thumb.src = url;
    thumb.alt = '';
    thumb.loading = 'lazy';
  } else {
    thumb = el('div', 'thumb');
    thumb.append(icon('image'));
  }

  const body = el('div');
  const meta = el('div', 'meta');
  const when = el('span');
  when.append(icon('clock'), document.createTextNode(row.date ? formatDate(row.date) : 'No date'));
  meta.append(el('strong', '', `#${row.n}`), when, el('span', 'badge'));
  const details = el('details');
  details.append(el('summary', '', row.text.split('\n')[0].slice(0, 90) || '(no text)'), el('p', '', row.text));
  body.append(meta, details, el('div', 'file', row.imageName), el('div', 'problems'));
  li.append(box, thumb, body);
  return li;
}

/** Refreshes badges, filters, counts and buttons without rebuilding the list. */
function update() {
  const query = $('search').value.trim().toLowerCase();
  let visible = 0;
  for (const row of rows) {
    const li = $(`post-${row.n}`);
    const status = statusOf(row);
    li.classList.toggle('selected', selected.has(row.n));
    const box = li.querySelector('input');
    box.checked = selected.has(row.n);
    box.disabled = busy;
    const badge = li.querySelector('.badge');
    badge.className = `badge ${status}`;
    badge.textContent = { ready: 'Ready', issues: 'Issue', filled: 'Filled', fail: 'Check' }[status];
    li.querySelector('.problems').replaceChildren(...[...row.problems, ...(notes.get(row.n) ?? [])].map((text) => {
      const line = el('div', 'issue');
      line.append(icon('alert'), el('span', '', text));
      return line;
    }));
    li.hidden = !(inFilter(row, filter) && `${row.text} ${row.imageName}`.toLowerCase().includes(query));
    if (!li.hidden) visible++;
  }
  for (const tab of $('tabs').children) {
    tab.querySelector('b').textContent = rows.filter((r) => inFilter(r, tab.dataset.filter)).length;
    tab.setAttribute('aria-pressed', String(tab.dataset.filter === filter));
  }
  show('empty', rows.length > 0 && visible === 0);
  $('fill').querySelector('span').textContent = selected.size ? `Fill ${plural(selected.size, 'selected post')}` : 'Select posts to fill';
  $('fill').disabled = !selected.size || !files.length;
  for (const id of ['sheet', 'folder', 'zone', 'maxDays', 'forget', 'from', 'to', 'applyRange', 'pickReady', 'pickNext', 'pickNone']) $(id).disabled = busy;
}

function rebuild(resetSelection) {
  forgetResume();
  thumbs.forEach(URL.revokeObjectURL);
  thumbs = [];
  notes = new Map();
  rows = sheet ? buildRows(sheet.records, files, { date1904: sheet.date1904, ...settings }) : [];
  if (resetSelection) selected = new Set();
  selected = new Set([...selected].filter((n) => n <= rows.length));
  $('list').replaceChildren(...rows.map(postItem));
  const ready = rows.length > 0 && files.length > 0;
  show('chooser', ready);
  show('bar');
  show('fill', ready);
  $('from').max = $('to').max = rows.length || 1;
  if (resetSelection) {
    $('from').value = 1;
    $('to').value = Math.min(10, rows.length || 1);
    $('rangeNote').textContent = '';
  }
  $('sheetInfo').textContent = sheet ? `${plural(rows.length, 'post')} found` : 'Click or drop an .xlsx file';
  const matched = rows.filter((r) => r.file).length;
  $('folderInfo').textContent = !files.length ? 'Click to choose a folder'
    : sheet ? `${matched} of ${rows.length} images matched` : plural(files.length, 'file');
  $('sheetDrop').classList.toggle('done', !!sheet);
  $('folderDrop').classList.toggle('done', files.length > 0);
  update();
}

function choose(numbers, note) {
  selected = new Set(numbers);
  $('rangeNote').textContent = note;
  forgetResume();
  update();
}

// ---------- files and settings ----------

async function loadSheet(file) {
  sheet = null;
  $('sheetName').textContent = file?.name ?? 'Excel file';
  try {
    if (file) {
      const data = await readXlsx(await file.arrayBuffer());
      sheet = { records: toRecords(data.rows), date1904: data.date1904 };
    }
    report('');
  } catch (error) { report(error.message, true); }
  rebuild(true);
}
$('sheet').addEventListener('change', (e) => loadSheet(e.target.files[0]));
for (const type of ['dragover', 'dragleave', 'drop']) {
  $('sheetDrop').addEventListener(type, (event) => {
    event.preventDefault();
    $('sheetDrop').classList.toggle('over', type === 'dragover' && !busy);
    if (type !== 'drop' || busy) return;
    const file = event.dataTransfer.files[0];
    if (file?.name.toLowerCase().endsWith('.xlsx')) loadSheet(file);
    else report('Please drop an .xlsx file.', true);
  });
}
// A file dropped elsewhere must not replace the panel.
for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault());

$('folder').addEventListener('change', (event) => {
  files = [...event.target.files];
  $('folderName').textContent = files[0]?.webkitRelativePath.split('/')[0] || 'Image folder';
  rebuild(false);
});

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
$('zone').append(new Option(`My computer's time (${localZone})`, 'local'), new Option('UAE time (UTC+4)', 'uae'));

async function saveSettings() {
  const days = Math.round(Number($('maxDays').value));
  settings = { zone: $('zone').value, maxDays: days >= 1 && days <= 75 ? days : DEFAULT_MAX_DAYS };
  $('maxDays').value = settings.maxDays;
  rebuild(true);
  await chrome.storage.local.set({ settings });
}
$('zone').addEventListener('change', saveSettings);
$('maxDays').addEventListener('change', saveSettings);
$('forget').addEventListener('click', async () => {
  filled = new Set();
  await chrome.storage.local.remove('filled');
  rebuild(false);
});

for (const [button, panel] of [['helpBtn', 'help'], ['settingsBtn', 'settings']]) {
  $(button).addEventListener('click', () => {
    show(panel, $(panel).hidden);
    $(button).setAttribute('aria-expanded', String(!$(panel).hidden));
    if (!$(panel).hidden) $(panel).scrollIntoView({ block: 'nearest' });
  });
}

// ---------- selection ----------

$('applyRange').addEventListener('click', () => {
  const from = Number($('from').value), to = Number($('to').value);
  if (![from, to].every((n) => Number.isInteger(n) && n >= 1 && n <= rows.length)) {
    $('rangeNote').textContent = `Enter numbers from 1 to ${rows.length}.`;
    return;
  }
  const { picked, skipped } = selectRange(rows, from, to);
  choose(picked, `${plural(picked.length, 'post')} selected.` + (skipped.length
    ? ` Left out because of issues: ${describe(skipped)}. Tick one to fill it anyway.` : ''));
});
$('pickReady').addEventListener('click', () => {
  const picked = rows.filter(isReady).map((r) => r.n);
  choose(picked, `${plural(picked.length, 'ready post')} selected.`);
});
$('pickNext').addEventListener('click', () => {
  const picked = nextUnfilled(rows, filled, 10);
  choose(picked, picked.length ? `Selected posts ${describe(picked)}.` : 'No ready posts are left to fill.');
});
$('pickNone').addEventListener('click', () => choose([], ''));
$('tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('button');
  if (tab) { filter = tab.dataset.filter; update(); }
});
$('search').addEventListener('input', update);

// ---------- filling ----------

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith(PAGE)) throw new Error('Open the "Bulk schedule posts" page in this window, then try again.');
  return tab.id;
}

async function inPage(tabId, method, arg) {
  await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['content/fill.js'] });
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId }, world: 'MAIN', args: [method, arg ?? null],
    func: (name, value) => window.__metaBulkFiller[name](value),
  });
  if (!injection?.result && injection?.result !== 0) throw new Error('The page did not respond. Reload it and try again.');
  return injection.result;
}

const readImage = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ name: file.name, type: file.type || 'image/png', dataUrl: reader.result });
  reader.onerror = () => reject(new Error(`Could not read ${file.name}. Choose the folder again.`));
  reader.readAsDataURL(file);
});

/** queue[i] goes into page row i + 1. `start` is where to continue after a stop or error. */
async function run(tabId, queue, start = 0) {
  busy = true;
  stopRequested = false;
  resume = null;
  show('idle', false); show('confirm', false); show('retry', false); show('running'); report('');
  update();
  let at = start, end = queue.length, failure = null;
  try {
    end = Math.min(queue.length, await inPage(tabId, 'ensureRows', queue.length));
    if (at >= end) throw new Error('The page has no row for this post, and no more could be added.');
    $('progress').max = end;
    for (; at < end && !stopRequested; at++) {
      const row = rows[queue[at] - 1];
      $('progress').value = at;
      $('progressText').textContent = `Filling post #${row.n} (${at + 1} of ${end}). Keep the Meta tab in front.`;
      $(`post-${row.n}`).scrollIntoView({ block: 'nearest' });
      // Checked again here because time has passed since the files were loaded.
      const state = scheduleState(row.date, new Date(), settings.maxDays);
      const result = await inPage(tabId, 'fillRow', {
        index: at,
        text: row.text,
        image: row.file ? await readImage(row.file) : null,
        date: state === 'ok' ? row.date : null,
      });
      if (!result.ok) throw new Error(result.error);
      const found = [...result.warnings];
      if (!row.file) found.push('No image attached');
      if (!row.text) found.push('No text added');
      if (!result.scheduled) found.push(`Page row ${at + 1} is not scheduled`);
      notes.set(row.n, found);
      if (!found.length) {
        filled.add(postKey(row));
        await chrome.storage.local.set({ filled: [...filled].slice(-3000) });
      }
      selected.delete(row.n);
      update();
    }
  } catch (error) {
    failure = error;
    const n = queue[Math.min(at, queue.length - 1)];
    notes.set(n, [error.message]);
  }
  busy = false;
  show('running', false); show('idle');

  const done = queue.slice(0, at);
  const lines = [];
  if (failure) lines.push(`Stopped at post #${queue[at] ?? queue.at(-1)}.\n${failure.message}\n${plural(done.length, 'earlier post')} kept.`);
  else lines.push(`${plural(done.length, 'post')} filled. Review the Meta page, then publish yourself.`);
  const unscheduled = done.map((n, i) => (notes.get(n)?.some((t) => t.includes('is not scheduled')) ? i + 1 : 0)).filter(Boolean);
  const attention = done.filter((n) => notes.get(n)?.length);
  if (attention.length) lines.push(`Check posts: ${describe(attention)}`);
  if (unscheduled.length) lines.push(`WARNING: page row(s) ${describe(unscheduled)} are not scheduled. Delete them or set a date. "Publish now" rows go live immediately.`);

  if (at < end && (failure || stopRequested)) {
    resume = { tabId, queue, at };
    $('retry').querySelector('span').textContent = `${failure ? 'Retry' : 'Continue'} from post #${queue[at]}`;
    show('retry');
  } else if (!failure && end < queue.length) {
    const left = queue.slice(end);
    selected = new Set(left);
    lines.push(`Meta allowed only ${end} rows. Publish this batch, open a new bulk page, then fill posts ${describe(left)} (already selected).`);
  }
  update();
  report(lines.join('\n'), !!failure || attention.length > 0);
}

$('fill').addEventListener('click', async () => {
  if (busy) return;
  try {
    const queue = [...selected].sort((a, b) => a - b);
    const tabId = await activeTab();
    const page = await inPage(tabId, 'inspect');
    if (!page.rowCount) throw new Error('No post rows found. Wait for the page to load. Meta must be in English.');
    let question = `Fill posts ${describe(queue)} for "${page.pageName || 'the selected page'}"?\nThey go into page rows 1 to ${queue.length}.`;
    const clash = page.used.filter((n) => n <= queue.length);
    if (clash.length) question += `\n\nRows ${describe(clash)} already have content. Text and dates get overwritten, but existing images stay. For a clean batch, cancel and reload the page.`;
    const late = queue.filter((n) => scheduleState(rows[n - 1].date, new Date(), settings.maxDays) !== 'ok');
    if (late.length) question += `\n\nPosts ${describe(late)} cannot be scheduled and will need a date on Meta.`;
    $('question').textContent = question;
    $('yes').onclick = () => run(tabId, queue);
    show('idle', false); show('confirm'); report('');
  } catch (error) { report(error.message, true); }
});
$('no').addEventListener('click', () => { show('confirm', false); show('idle'); });
$('stop').addEventListener('click', () => { stopRequested = true; $('progressText').textContent = 'Stopping after this post…'; });
$('retry').addEventListener('click', async () => {
  if (busy || !resume) return;
  try {
    const tabId = await activeTab();
    if (tabId !== resume.tabId) throw new Error('Switch back to the Meta tab you were filling.');
    run(tabId, resume.queue, resume.at);
  } catch (error) { report(error.message, true); }
});
$('openPage').addEventListener('click', () => chrome.tabs.create({ url: 'https://business.facebook.com/latest/home' }));

const stored = await chrome.storage.local.get(['settings', 'filled']);
settings = { ...settings, ...stored.settings };
filled = new Set(stored.filled ?? []);
$('zone').value = settings.zone;
$('maxDays').value = settings.maxDays;
rebuild(true);
