'use strict';

const STORAGE_KEY = 'checkflow-lite.v1';

/* ---------- tiny DOM helper ---------- */

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

/* ---------- data model ---------- */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const task = (title, extra = {}) =>
  ({ id: uid(), type: 'task', title, done: false, notes: '', noteOpen: false, ...extra });
const heading = (title, extra = {}) =>
  ({ id: uid(), type: 'heading', title, collapsed: false, ...extra });

function seedState() {
  const welcome = {
    id: uid(),
    name: 'Welcome tour',
    items: [
      heading('Basics'),
      task('Check me off'),
      task('Click any text to edit it in place'),
      task('Open my notes with the ✎ button →', { notes: 'Notes live here and autosave as you type. Esc closes the panel.', noteOpen: true }),
      task('Add new tasks with the bar at the bottom'),
      heading('Organizing'),
      task('Drag me by the ⠿ handle to reorder'),
      task('Collapse a section with the ▾ chevron', { notes: 'Dragging a section header moves the whole section with it.' }),
      task('Create more checklists with “+ List” in the top bar'),
      task('Export JSON to back up — Import to restore or merge'),
    ],
  };
  const mac = {
    id: uid(),
    name: 'MacBook Air M4 setup',
    items: [
      heading('Phase 0 — First boot & security'),
      task('Choose “Set Up Later” at the Apple ID step in Setup Assistant'),
      task('Create a new Apple ID with a personal email', { notes: 'Never the riverside.fm one. Unlocks App Store, iCloud (5GB free), Find My.' }),
      task('Turn on FileVault + Firewall + Find My', { notes: 'Save the FileVault recovery key in Bitwarden.' }),
      task('Run Software Update to latest macOS', { notes: 'Hard prerequisite — Command Line Tools installs fail below Tahoe 26.2.' }),
      task('Sign into the App Store with the new Apple ID', { notes: 'Required for the `mas` lines in the Brewfile.' }),
      heading('Phase 1 — Dev foundation'),
      task('Install Xcode Command Line Tools', { notes: 'xcode-select --install' }),
      task('Install Homebrew', { notes: 'Official script at brew.sh. `brew bundle` is built into core — do NOT tap homebrew/bundle.' }),
      task('Run the Brewfile', { notes: 'Save the Brewfile from the vault note as ~/Brewfile, then:\nbrew bundle --file=~/Brewfile' }),
      task('Copy Ghostty config, then launch cmux', { notes: 'cmux reads ~/.config/ghostty/config — configure Ghostty first.\nInclude: unfocused-split-opacity = 0.65\ncmux.json: "automation": { "claudeCodeIntegration": true }' }),
      task('Install Node via nvm + pnpm standalone', { notes: 'nvm install --lts\ncurl -fsSL https://get.pnpm.io/install.sh | sh -\n(standalone script, not corepack — Corepack is gone from Node 25+)' }),
      task('Set git identity + new SSH key', { notes: 'git config --global user.name "greythehound"\nssh-keygen -t ed25519\nAdd the public key on github.com, then: ssh -T git@github.com → “Hi greythehound!”' }),
      task('Create private dotfiles repo', { notes: 'greythehound/dotfiles — commit .zshrc + Ghostty/cmux/Helix configs as they stabilize.' }),
      heading('Phase 2 — AI coding (free first)'),
      task('Sign into Codex CLI with a free ChatGPT account'),
      task('Point opencode at Ollama', { notes: 'Unlimited zero-cloud-spend agentic practice. Copilot Free cannot authenticate into opencode — paid tiers only.' }),
      task('Enable GitHub Copilot Free in VS Code', { notes: '2,000 completions + 50 chat requests/month — treat as autocomplete.' }),
      task('Pull local models', { notes: 'ollama pull qwen3.5:9b   (main, 6.6GB)\nollama pull qwen3.5:4b   (fast agent loops)\n16GB RAM ceiling ≈ 7–9B models at Q4.' }),
      task('Hand-build a tiny agent', { notes: 'A loop of LLM call + tool execution against a free Gemini API key from Google AI Studio. Best single learning exercise.' }),
      heading('Phase 3 — Family & wife’s business'),
      task('Scaffold the site with Astro, deploy to Vercel/Netlify free tier'),
      task('Buy a custom domain (~$12/yr — the only forced cost)'),
      task('Set up Canva Free for social posts'),
      task('Create the first budget in Actual'),
      heading('Phase 4 — Everyday'),
      task('Set up Bitwarden FIRST, before creating all the new accounts'),
      task('Chrome with a personal Google profile'),
      task('IINA for local movies (VLC as codec fallback)'),
      task('First Time Machine backup to an external drive', { notes: 'iCloud free (5GB) is not a backup.' }),
      task('Obsidian personal vault as a private git repo'),
    ],
  };
  return { version: 1, activeListId: welcome.id, lists: [welcome, mac] };
}

/* ---------- persistence ---------- */

function isValidLists(lists) {
  return Array.isArray(lists) && lists.length > 0 && lists.every((l) =>
    l && typeof l === 'object' && typeof l.name === 'string' && Array.isArray(l.items) &&
    l.items.every((it) =>
      it && typeof it === 'object' && typeof it.title === 'string' &&
      (it.type === 'task' || it.type === 'heading' || it.type === undefined)));
}

function normalizeList(l) {
  return {
    id: uid(),
    name: l.name,
    items: l.items.map((it) => it.type === 'heading'
      ? { id: uid(), type: 'heading', title: it.title, collapsed: !!it.collapsed }
      : { id: uid(), type: 'task', title: it.title, done: !!it.done, notes: typeof it.notes === 'string' ? it.notes : '', noteOpen: !!it.noteOpen }),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && isValidLists(data.lists)) return data;
    }
  } catch { /* corrupted or unavailable — fall through to seed */ }
  return seedState();
}

let state = loadState();
let saveFailedOnce = false;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    if (!saveFailedOnce) {
      saveFailedOnce = true;
      toast('Could not save — browser storage is unavailable. Export JSON to keep your data.');
    }
  }
}

const activeList = () => state.lists.find((l) => l.id === state.activeListId) || state.lists[0];

/* A heading's "block" = the heading plus every task until the next heading. */
function blockIds(list, item) {
  if (item.type !== 'heading') return [item.id];
  const ids = [item.id];
  for (let i = list.items.indexOf(item) + 1; i < list.items.length; i++) {
    if (list.items[i].type === 'heading') break;
    ids.push(list.items[i].id);
  }
  return ids;
}

/* ---------- rendering ---------- */

const rowsEl = $('#rows');
const listSelect = $('#list-select');
const listNameInput = $('#list-name');
const progressText = $('#progress-text');
const progressBar = $('#progress-bar');

function render() {
  if (!state.lists.length) state.lists.push({ id: uid(), name: 'My checklist', items: [] });
  if (!state.lists.some((l) => l.id === state.activeListId)) state.activeListId = state.lists[0].id;
  const list = activeList();

  listSelect.replaceChildren(...state.lists.map((l) =>
    el('option', { value: l.id }, l.name || 'Untitled list')));
  listSelect.value = state.activeListId;
  listNameInput.value = list.name;

  const tasks = list.items.filter((i) => i.type === 'task');
  const done = tasks.filter((t) => t.done).length;
  progressText.textContent = tasks.length ? `${done} / ${tasks.length} done` : '';
  progressBar.style.width = tasks.length ? `${(100 * done) / tasks.length}%` : '0';

  rowsEl.replaceChildren();
  let hidden = false;
  for (const item of list.items) {
    if (item.type === 'heading') {
      hidden = item.collapsed;
      rowsEl.append(renderHeading(list, item));
    } else if (!hidden) {
      rowsEl.append(renderTask(item));
    }
  }
  if (!list.items.length) {
    rowsEl.append(el('div', { class: 'empty' }, 'Empty list — add your first task below.'));
  }
}

function dragHandle() {
  return el('span', { class: 'handle', title: 'Drag to reorder' }, '⠿');
}

function autosize(ta) {
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
}

function renderTask(item) {
  const noteBtn = el('button', {
    class: 'icon-btn note-btn' + (item.notes.trim() ? ' has-note' : ''),
    title: item.noteOpen ? 'Hide notes' : 'Notes',
    onclick: () => { item.noteOpen = !item.noteOpen; save(); render(); },
  }, '✎');

  const row = el('div', { class: 'row' },
    dragHandle(),
    el('input', {
      type: 'checkbox', class: 'check', checked: item.done,
      onchange: (e) => { item.done = e.target.checked; save(); render(); },
    }),
    el('input', {
      class: 'title', value: item.title, placeholder: 'Untitled task',
      oninput: (e) => { item.title = e.target.value; save(); },
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    }),
    noteBtn,
    el('button', { class: 'icon-btn del-btn', title: 'Delete task', onclick: () => removeItem(item) }, '×'),
  );

  const wrap = el('div', { class: 'item task' + (item.done ? ' done' : ''), dataset: { id: item.id } }, row);

  if (item.noteOpen) {
    const ta = el('textarea', {
      class: 'note', placeholder: 'Notes… (autosaved)', value: item.notes,
      oninput: (e) => {
        item.notes = e.target.value;
        autosize(ta);
        save();
        noteBtn.classList.toggle('has-note', !!e.target.value.trim());
      },
      onkeydown: (e) => { if (e.key === 'Escape') { item.noteOpen = false; save(); render(); } },
    });
    wrap.append(el('div', { class: 'note-panel' }, ta));
    requestAnimationFrame(() => autosize(ta));
  }

  wireDrag(wrap);
  return wrap;
}

function renderHeading(list, item) {
  const ids = blockIds(list, item).slice(1);
  const sectionTasks = ids.map((id) => list.items.find((i) => i.id === id));
  const done = sectionTasks.filter((t) => t.done).length;

  const row = el('div', { class: 'row' },
    dragHandle(),
    el('button', {
      class: 'icon-btn chev' + (item.collapsed ? ' closed' : ''),
      title: item.collapsed ? 'Expand section' : 'Collapse section',
      onclick: () => { item.collapsed = !item.collapsed; save(); render(); },
    }, '▾'),
    el('input', {
      class: 'title', value: item.title, placeholder: 'Section name',
      oninput: (e) => { item.title = e.target.value; save(); },
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    }),
    el('span', { class: 'badge' }, sectionTasks.length ? `${done}/${sectionTasks.length}` : ''),
    el('button', {
      class: 'icon-btn del-btn',
      title: 'Delete section header (its tasks stay)',
      onclick: () => removeItem(item),
    }, '×'),
  );

  const wrap = el('div', { class: 'item heading', dataset: { id: item.id } }, row);
  wireDrag(wrap);
  return wrap;
}

/* ---------- drag & drop (HTML5 DnD, handle-initiated) ---------- */

let dragCtx = null;
let dropBeforeId = null;
const indicator = el('div', { class: 'drop-indicator' });

function wireDrag(wrap) {
  const handle = wrap.querySelector('.handle');
  handle.addEventListener('mousedown', () => { wrap.draggable = true; });
  wrap.addEventListener('dragstart', onDragStart);
  wrap.addEventListener('dragend', onDragEnd);
}

// A plain click on the handle (no drag) must not leave the row draggable,
// or text selection inside it would start row-drags.
document.addEventListener('mouseup', () => {
  if (dragCtx) return;
  rowsEl.querySelectorAll('.item[draggable="true"]').forEach((w) => { w.draggable = false; });
});

function onDragStart(e) {
  const wrap = e.currentTarget;
  const list = activeList();
  const item = list.items.find((i) => i.id === wrap.dataset.id);
  if (!item) { e.preventDefault(); return; }
  dragCtx = { ids: blockIds(list, item) };
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', item.id); } catch { /* older browsers */ }
  // Ghost styling is deferred: mutating the element inside dragstart would
  // change the drag image Chrome captures.
  setTimeout(() => {
    if (!dragCtx) return;
    for (const id of dragCtx.ids) {
      rowsEl.querySelector(`.item[data-id="${id}"]`)?.classList.add('drag-ghost');
    }
  });
}

function onDragEnd(e) {
  e.currentTarget.draggable = false;
  dragCtx = null;
  dropBeforeId = null;
  indicator.remove();
  rowsEl.querySelectorAll('.drag-ghost').forEach((w) => w.classList.remove('drag-ghost'));
}

rowsEl.addEventListener('dragover', (e) => {
  if (!dragCtx) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const wraps = [...rowsEl.querySelectorAll('.item:not(.drag-ghost)')];
  let before = null;
  for (const w of wraps) {
    const r = w.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) { before = w; break; }
  }
  dropBeforeId = before ? before.dataset.id : null;
  if (before) rowsEl.insertBefore(indicator, before);
  else rowsEl.append(indicator);
});

rowsEl.addEventListener('drop', (e) => {
  if (!dragCtx) return;
  e.preventDefault();
  moveItems(dragCtx.ids, dropBeforeId);
});

function moveItems(ids, beforeId) {
  if (ids.includes(beforeId)) return;
  const list = activeList();
  const moving = list.items.filter((it) => ids.includes(it.id));
  const rest = list.items.filter((it) => !ids.includes(it.id));
  let idx = beforeId ? rest.findIndex((it) => it.id === beforeId) : rest.length;
  if (idx < 0) idx = rest.length;
  rest.splice(idx, 0, ...moving);
  list.items = rest;
  save();
  render();
}

/* ---------- delete + undo ---------- */

let pendingUndo = null;
let toastTimer = null;
const toastEl = $('#toast');

function toast(msg, action) {
  toastEl.replaceChildren(
    el('span', {}, msg),
    action ? el('button', { class: 'toast-btn', onclick: action.onclick }, action.label) : null,
  );
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 6000);
}

function removeItem(item) {
  const list = activeList();
  const idx = list.items.indexOf(item);
  if (idx < 0) return;
  list.items.splice(idx, 1);
  pendingUndo = { listId: list.id, index: idx, item };
  save();
  render();
  toast(`Deleted “${(item.title || 'untitled').slice(0, 40)}”`, { label: 'Undo', onclick: undoDelete });
}

function undoDelete() {
  if (!pendingUndo) return;
  const list = state.lists.find((l) => l.id === pendingUndo.listId);
  if (list) {
    list.items.splice(Math.min(pendingUndo.index, list.items.length), 0, pendingUndo.item);
    save();
    render();
  }
  pendingUndo = null;
  toastEl.hidden = true;
}

/* ---------- modal ---------- */

const modalRoot = $('#modal-root');

function openModal(children) {
  modalRoot.replaceChildren(el('div', { class: 'modal' }, children));
  modalRoot.hidden = false;
}
function closeModal() {
  modalRoot.hidden = true;
  modalRoot.replaceChildren();
}

function confirmModal({ title, body, confirmLabel = 'OK', danger = false }) {
  return new Promise((resolve) => {
    openModal([
      el('h3', {}, title),
      el('p', {}, body),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn', onclick: () => { closeModal(); resolve(false); } }, 'Cancel'),
        el('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { closeModal(); resolve(true); } }, confirmLabel),
      ),
    ]);
  });
}

function importModal(lists) {
  const n = lists.length;
  const t = lists.reduce((s, l) => s + l.items.filter((i) => i.type === 'task').length, 0);
  return new Promise((resolve) => {
    openModal([
      el('h3', {}, 'Import JSON'),
      el('p', {}, `The file contains ${n} list${n === 1 ? '' : 's'} (${t} task${t === 1 ? '' : 's'}). How do you want to import it?`),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn', onclick: () => { closeModal(); resolve('cancel'); } }, 'Cancel'),
        el('button', { class: 'btn primary', onclick: () => { closeModal(); resolve('merge'); } }, 'Add as new lists'),
        el('button', { class: 'btn danger', onclick: () => { closeModal(); resolve('replace'); } }, 'Replace everything'),
      ),
    ]);
  });
}

/* ---------- top bar wiring ---------- */

listSelect.addEventListener('change', () => {
  state.activeListId = listSelect.value;
  save();
  render();
});

listNameInput.addEventListener('input', () => {
  activeList().name = listNameInput.value;
  save();
  const opt = listSelect.querySelector(`option[value="${state.activeListId}"]`);
  if (opt) opt.textContent = listNameInput.value || 'Untitled list';
});

$('#new-list').addEventListener('click', () => {
  const l = { id: uid(), name: 'New list', items: [] };
  state.lists.push(l);
  state.activeListId = l.id;
  save();
  render();
  listNameInput.focus();
  listNameInput.select();
});

$('#delete-list').addEventListener('click', async () => {
  const list = activeList();
  const n = list.items.filter((i) => i.type === 'task').length;
  const ok = await confirmModal({
    title: `Delete “${list.name || 'Untitled list'}”?`,
    body: `This removes the list and its ${n} task${n === 1 ? '' : 's'}. Export JSON first if you're unsure.`,
    confirmLabel: 'Delete list',
    danger: true,
  });
  if (!ok) return;
  state.lists = state.lists.filter((l) => l.id !== list.id);
  save();
  render();
});

/* ---------- add bar ---------- */

const newTitleInput = $('#new-title');

function addItem(type) {
  const title = newTitleInput.value.trim();
  if (type === 'task' && !title) { newTitleInput.focus(); return; }
  const list = activeList();
  list.items.push(type === 'task' ? task(title) : heading(title || 'New section'));
  newTitleInput.value = '';
  save();
  render();
  newTitleInput.focus();
}

$('#add-task').addEventListener('click', () => addItem('task'));
$('#add-section').addEventListener('click', () => addItem('heading'));
newTitleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addItem('task'); });

/* ---------- export / import ---------- */

$('#export-json').addEventListener('click', () => {
  const payload = {
    app: 'checkflow-lite',
    version: 1,
    exportedAt: new Date().toISOString(),
    activeListId: state.activeListId,
    lists: state.lists,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `checklist-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const importInput = $('#import-file');
$('#import-json').addEventListener('click', () => importInput.click());

importInput.addEventListener('change', () => {
  const file = importInput.files[0];
  importInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    let lists;
    try {
      const data = JSON.parse(reader.result);
      lists = Array.isArray(data) ? data : data.lists;
      if (!isValidLists(lists)) throw new Error('bad shape');
    } catch {
      toast('Import failed — not a valid checklist JSON file.');
      return;
    }
    const normalized = lists.map(normalizeList);
    const choice = await importModal(normalized);
    if (choice === 'replace') {
      state = { version: 1, activeListId: normalized[0].id, lists: normalized };
    } else if (choice === 'merge') {
      state.lists.push(...normalized);
      state.activeListId = normalized[0].id;
    } else {
      return;
    }
    save();
    render();
    toast(choice === 'replace'
      ? 'Imported — all data replaced.'
      : `Imported ${normalized.length} list${normalized.length === 1 ? '' : 's'}.`);
  };
  reader.readAsText(file);
});

/* ---------- go ---------- */

save();
render();
