// Runs inside the Meta page (MAIN world). All page selectors are in SEL.
// SAFETY: every click goes through press(), which only accepts controls inside a post row,
// the schedule pop-up, or "Add post". The bottom Publish button is never touched.
(() => {
  const SEL = {
    row: 'tr[role="row"]',
    editor: '[contenteditable="true"]',
    button: '[role="button"]',
    dateInput: 'input[placeholder="dd/mm/yyyy"]',
    hours: 'input[aria-label="hours"]',
    minutes: 'input[aria-label="minutes"]',
    segment: '[role="button"][aria-pressed]',
  };
  const CELL = { media: 2, text: 3, schedule: 4 };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const label = (el) => (el.innerText ?? el.textContent ?? '').replace(/\u200b/g, '').trim();
  const squash = (s) => s.replace(/[\s\u200b]+/g, '');

  async function until(check, message, timeout = 10000) {
    const end = Date.now() + timeout;
    for (;;) {
      const value = check();
      if (value) return value;
      if (Date.now() > end) throw new Error(message);
      await sleep(150);
    }
  }

  const rows = () => $$(SEL.row).filter((r) => r.querySelector(SEL.editor));
  const cell = (index, which) => {
    const row = rows()[index];
    if (!row) throw new Error(`Row ${index + 1} is not on the page.`);
    return row.children[CELL[which]];
  };
  const buttonNamed = (name, root = document) => $$(SEL.button, root).find((b) => label(b) === name);

  function press(el, kind) {
    const inRow = !!el.closest(SEL.row);
    const allowed = {
      row: inRow,
      segment: el.matches(SEL.segment) && label(el) === 'Schedule',
      update: label(el) === 'Update',
      add: label(el) === 'Add post',
    }[kind];
    if (!allowed || label(el) === 'Publish') throw new Error(`Blocked an unexpected click on "${label(el)}".`);
    el.click();
  }

  function inspect() {
    const list = rows();
    if (!list.length) return { rowCount: 0, used: [] };
    const used = list.map((row, i) => {
      const hasText = squash(label(row.querySelector(SEL.editor))) !== '';
      const hasMedia = !!row.children[CELL.media].querySelector('img, video');
      const scheduled = /^Schedule/.test(label(row.children[CELL.schedule]));
      return hasText || hasMedia || scheduled ? i + 1 : 0;
    }).filter(Boolean);
    const picker = list[0].children[1]?.querySelector('[role="combobox"]');
    return { rowCount: list.length, used, pageName: picker ? label(picker).split('\n')[0] : '' };
  }

  /** Adds rows until there are `wanted`, or Meta stops allowing more. */
  async function ensureRows(wanted) {
    while (rows().length < wanted) {
      const before = rows().length;
      const add = buttonNamed('Add post');
      if (!add || add.getAttribute('aria-disabled') === 'true') break;
      press(add, 'add');
      try { await until(() => rows().length > before, 'limit', 5000); } catch { break; }
    }
    return rows().length;
  }

  async function attach(index, image) {
    if (cell(index, 'media').querySelector('img, video')) return 'Row already had media, so the image was not replaced';
    // Decoded by hand: the page's security policy may block fetch() on data: URLs.
    const bytes = Uint8Array.from(atob(image.dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
    const file = new File([bytes], image.name, { type: image.type });
    // Meta creates a detached file input and clicks it. Catch it so no file dialog opens.
    const original = HTMLInputElement.prototype.click;
    let input = null;
    HTMLInputElement.prototype.click = function () {
      if (this.type === 'file') input = this;
      else original.call(this);
    };
    try {
      const add = buttonNamed('Add photo/video', cell(index, 'media'));
      if (!add) throw new Error('"Add photo/video" button not found.');
      press(add, 'row');
      await until(() => input, 'Meta did not open a file chooser.');
    } finally {
      HTMLInputElement.prototype.click = original;
    }
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.style.display = 'none';
    document.body.appendChild(input);
    try {
      input.files = transfer.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await until(() => cell(index, 'media').querySelector('img, video'), 'The image did not finish uploading.', 90000);
    } finally {
      input.remove();
    }
    return null;
  }

  async function write(index, text) {
    const editor = () => cell(index, 'text').querySelector(SEL.editor);
    const matches = () => squash(label(editor())) === squash(text);
    if (matches()) return;
    editor().scrollIntoView({ block: 'center' });
    editor().focus();
    await sleep(150);
    if (squash(label(editor()))) {
      document.execCommand('selectAll');
      await sleep(250);
    }
    const data = new DataTransfer();
    data.setData('text/plain', text);
    editor().dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await until(matches, 'The post text did not appear correctly in the text box.', 6000);
    editor().blur();
  }

  async function spin(selector, target) {
    const field = () => document.querySelector(selector);
    field().focus();
    for (let i = 0; i < 70; i++) {
      const now = Number(field().getAttribute('aria-valuenow'));
      if (now === target && field().getAttribute('aria-valuenow') !== null) return;
      const up = !(now > target);
      field().dispatchEvent(new KeyboardEvent('keydown', {
        key: up ? 'ArrowUp' : 'ArrowDown', code: up ? 'ArrowUp' : 'ArrowDown', keyCode: up ? 38 : 40, bubbles: true, cancelable: true,
      }));
      await sleep(40);
    }
    throw new Error('Could not set the time.');
  }

  function scheduleShows(index, d) {
    const hhmm = `${String(d.h).padStart(2, '0')}:${String(d.min).padStart(2, '0')}`;
    const re = new RegExp(`Schedule[\\s\\S]*\\b0?${d.d} ${MONTHS[d.m - 1]}[a-z]* ${d.y}\\D+${hhmm}`);
    return re.test(label(cell(index, 'schedule')));
  }

  async function schedule(index, d) {
    if (scheduleShows(index, d)) return;
    const opener = $$(SEL.button, cell(index, 'schedule')).find((b) => /^(Publish now|Schedule)/.test(label(b)));
    if (!opener) throw new Error('Scheduling button not found.');
    opener.scrollIntoView({ block: 'center' });
    press(opener, 'row');
    const segment = await until(() => $$(SEL.segment).find((b) => label(b) === 'Schedule'), 'The scheduling pop-up did not open.');
    if (segment.getAttribute('aria-pressed') !== 'true') press(segment, 'segment');
    const date = await until(() => document.querySelector(SEL.dateInput), 'Date field (dd/mm/yyyy) not found.');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const pad = (n) => String(n).padStart(2, '0');
    date.focus();
    date.select();
    setValue.call(date, `${pad(d.d)}/${pad(d.m)}/${d.y}`);
    date.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    await sleep(400);
    date.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    await sleep(200);
    date.blur();
    await sleep(400);
    await spin(SEL.hours, d.h);
    await spin(SEL.minutes, d.min);
    await sleep(400);
    const update = await until(() => buttonNamed('Update'), '"Update" button not found.');
    if (update.getAttribute('aria-disabled') === 'true') throw new Error('Meta does not accept this date and time.');
    press(update, 'update');
    await until(() => scheduleShows(index, d), 'Meta did not accept this date and time.', 6000);
  }

  function closePopup() {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
  }

  /** Never throws: executeScript would lose the message. */
  async function fillRow({ index, text, image, date }) {
    const warnings = [];
    let step = 'image';
    try {
      if (image) {
        const note = await attach(index, image);
        if (note) warnings.push(note);
      }
      step = 'text';
      if (text) await write(index, text);
      step = 'schedule';
      if (date) {
        try { await schedule(index, date); }
        catch (error) {
          closePopup();
          warnings.push(`Not scheduled: ${error.message}`);
        }
      }
      return { ok: true, warnings, scheduled: !!date && scheduleShows(index, date) };
    } catch (error) {
      return { ok: false, error: `${step}: ${error.message}`, warnings };
    }
  }

  window.__metaBulkFiller = { inspect, ensureRows, fillRow };
})();
