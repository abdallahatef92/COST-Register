# UI review checklist – Cost Register Tool

For the reviewer pass and the deep test (see CLAUDE.md). Check each screen against part A, then score it with part B.
Rank findings blocker · major · minor · polish, with the screen and a screenshot.

Sources (trimmed and reworded for a plain HTML tool – React, mobile, marketing and animation rules left out):

- Part A: Vercel _Web Interface Guidelines_ (MIT, © Vercel Labs) – github.com/vercel-labs/web-interface-guidelines
- Part B: _impeccable_ critique rubric (Apache 2.0, Paul Bakaus) – github.com/pbakaus/impeccable

## A. Rules

### Keyboard and screen reader

- Icon-only buttons (↶ ↷ ⚙ ? ✕) have `aria-label` or `title`.
- Every input, select and search box has a label or `aria-label`.
- Actions are `<button>`, navigation is `<a>` – no clickable `<div>`/`<span>` without `role` + `tabindex` + Enter/Space.
- Every focusable element shows a visible focus ring (`:focus-visible`); no `outline:none` without a replacement.
- Sticky header, footer bar and side panels never cover the focused row.
- Messages that appear by themselves (saved, read, error, "data file?") use `aria-live="polite"`.
- Decorative icons/symbols are `aria-hidden`.
- Pop-ups and side panels: Esc closes, focus moves in and returns to the button that opened them.

### Numbers and tables (cost control)

- Amounts use tabular figures (`font-variant-numeric: tabular-nums`) and right alignment.
- One number format everywhere (`Intl.NumberFormat` / the Tool's `fmt`), one date format (30 Sep 2026).
- A total says what it covers: whole register, a filter, or a part ("of 143,336,452"). A ✓ or "ties to CJI3" only beside the whole.
- Counts on buttons, chips and group headers agree with the rows shown.
- Long text (Arabic descriptions, long PKG names) truncates with `…` and shows in full on hover; flex children have `min-width:0`.
- Empty lists show a sentence and the next action – never a blank table.
- Lists of more than a few hundred rows stay fast (paging, `content-visibility`, no layout reads while drawing).

### Forms and actions

- Never block paste; codes (PKG, cost element, PO) have `spellcheck="false"` and `autocomplete="off"`.
- Errors show next to the field; the first error gets focus.
- Placeholders end with `…` and show an example ("Search a word…").
- A destructive action (clear, delete, replace a file) asks first or can be undone.
- Unsaved changes warn before the page closes.

### Layout

- No sideways scroll at 1280 px; nothing cut off ("Searc", "Not code…") at 1280 and 1366 px.
- Click targets at least 24 × 24 px (32 px for main buttons).
- Layout with flex/grid, not measured in JavaScript.
- State a user would come back to (tab, filter, open panel) survives a reload or is easy to get back.

### Wording

- One name per thing, the same in the top bar, the page, the Excel file and the glossary.
- Buttons say what they do ("Create data file…", not "OK"); `…` when a dialog follows.
- Active voice, short sentences; SAP words as SAP uses them (WBS, PO, GL, CJI3).

## B. Critique score

### Cognitive load – count the failures (0–1 good · 2–3 fix soon · 4+ critical)

1. Single focus – the month-close task is not drowned by other elements.
2. Chunking – information in groups of 4 or fewer.
3. Grouping – related items sit together (spacing, border, shared background).
4. Hierarchy – it is clear at once what matters most on the screen.
5. One decision at a time.
6. Few choices – 4 or fewer visible options at a decision point; the rest in a menu.
7. Working memory – the user need not remember a figure from another screen to act here.
8. Progressive disclosure – detail only when asked for (drawer, ›, ⓘ).

### Nielsen's 10 heuristics – score each 0–4 (0 broken · 4 excellent), total out of 40

1. Visibility of status – step badges, difference to CJI3, saved / not saved.
2. Match with the real world – SAP and cost-control words, not developer words.
3. User control – undo/redo, ✕ on every filter, Esc one level back.
4. Consistency – same pattern, colour and name for the same thing.
5. Error prevention – checks before a wrong number reaches the Excel file.
6. Recognition over recall – pick lists, suggested codes, visible filters.
7. Flexibility – keyboard, bulk coding, search for the experienced user.
8. Minimalist design – nothing on screen that does not serve the monthly job.
9. Error recovery – messages say what is wrong and give the button that fixes it.
10. Help – glossary, ⓘ, Done-when lines where the user needs them.

### Personas – walk the screen as

- **New site/cost engineer** – first month, knows WBS/PO/GL, not our words (bucket, PKG, MNL).
- **Experienced cost controller** – month-end, in a hurry, wants keyboard and bulk actions.
- **Reviewer / manager** – opens the Excel file only; must follow the trail without the Tool.

### Severity

- **Blocker (P0)** – wrong number, lost data, or the job cannot be finished.
- **Major (P1)** – the user is misled or stuck without help.
- **Minor (P2)** – slows the user or looks inconsistent.
- **Polish (P3)** – small visual detail.
