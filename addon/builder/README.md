# Register Builder (add-on, test)

A small offline page for some users. You drop the SAP files and last month's register on it, and it exports **one Excel 365 workbook for all projects** (`Register_ALL_yyyy-mm.xlsx`). The coding is then done in Excel.

It is separate from the Cost Register Tool. It reuses the Tool's file recognition (`src/sniff.js`) and bucket rules (`src/rules.js`) read-only, and never changes them.

| Part | File |
|---|---|
| Reading the files and merging them by Line ID (Company \| Document \| Row \| Year) | `engine.js` |
| The workbook (Check, Reports, PO register, Lines, Maps, Budget, SAP sheets, Earlier years, Log) | `export.js` |
| Indirect report (live, Head › code › GL) and Expenses (as at export, Project › Bucket › Item) – the Tool's Expenses pages | `reports2.js` |
| A small .xlsx writer (shared strings, tables with a saved filter, live formulas with their cached results) | `xlsxw.js` |
| The page | `page.html` + `entry.js` |

## Commands

```bash
npm run build:builder
```

This writes `out/Register_Builder_vX.html` and `out/builder-site/index.html`; the second is released to `gh-pages/builder/`.

```bash
npm run test:builder
```

This runs the end-to-end checks on the masked SBAY and SUTH files: month 1, coding, month 2 with duplicates and a changed amount, gaps, Maps, earlier years.

## Rules

- Duplicate: the same Line ID with the same amount; it is ignored. A changed amount takes the new amount, keeps the codes, and is listed on the Check sheet.
- Codes (PKG / MNL / Note) are carried over from last month's register by Line ID.
- Bucket = `Maps` (project row first, then the all-projects row), otherwise the Tool's built-in rule. `⚠ no map` means no rule matched.
- Difference to CJI3 = for the months in the new CJI3, the register minus the file. It must be 0.
- Earlier fiscal years are kept as lines. Above 300,000 lines (or when chosen), they are summarised; their lines and codes stay on a hidden sheet.
