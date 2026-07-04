# Checkflow Lite

A single-purpose, fully local action checklist — inspired by Checkflow's task
list. No build step, no dependencies, no network: three files you open in a
browser.

## Use

Double-click `index.html` (Chrome recommended). That's it.

- **Add** tasks with the bottom bar (Enter adds), **+ Section** adds a group header.
- **Edit** any title by clicking it — it saves as you type.
- **Notes** per task via the ✎ button (autosaved textarea, Esc closes, blue dot = has notes).
- **Reorder** by dragging the ⠿ handle. Dragging a section header moves the
  whole section. Sections collapse via the ▾ chevron.
- **Multiple checklists** via the top-bar switcher; rename inline, `+ List`, `Delete`.
- **Delete** anything with × — a toast offers Undo for 6 seconds.

## Data

Everything lives in this browser's `localStorage` under the key
`checkflow-lite.v1`, scoped to the exact URL the page is opened from. Moving
the folder (or switching browsers/machines) means a fresh store — use
**Export JSON** / **Import JSON** to carry data across. Import offers
*merge* (add as new lists) or *replace everything*.

If `file://` storage misbehaves (Safari can partition it), serve the folder
instead: `python3 -m http.server` and open `http://localhost:8000`.

## Files

| File | Role |
|---|---|
| `index.html` | Static skeleton: top bar, list card, add bar, toast/modal roots |
| `styles.css` | All styling; light + dark via `prefers-color-scheme` |
| `app.js` | State, rendering, drag & drop, persistence, export/import |

## Design notes

- **State → render**: one `state` object is the single source of truth;
  structural changes call `save(); render()` (full re-render). Text edits call
  `save()` only, so the input keeps focus while typing.
- **Drag & drop** is the native HTML5 DnD API, initiated only from the handle.
  A heading drags its whole block (heading + tasks until the next heading).
- **Import is lenient**: it accepts a full export payload, a bare `{lists}`
  object, or a bare array of lists; items get fresh ids so merge never collides.
