# Cost Register – hand-over: one Excel workbook, one Register sheet

For a colleague who takes over. The last agreement comes first (Parts 1–4); what the tool does today is short and at the end (Part 6).
**CJI3 is the single source of truth and the difference to CJI3 must be 0.**

---

## 1. The agreement

- **People work in Excel.** The tool is a helper: it collects the SAP files, does the mapping and returns **one Excel workbook**.
- The workbook has **one clear sheet: `Register`** – the full register of all expenses, all months. This is where people code.
- Anything extra (detail, helper lists) is kept in **hidden sheets or a side file**, so the people see one sheet.
- Next month the **same workbook goes back into the tool with the new SAP files.** The tool reads the old codes and keeps them, reads only the new rows, and warns about what changed.
- The workbook is not changed by the tool except for adding rows and the warnings. People copy the new month as values into their own final sheet, as they do today.

## 2. The Register sheet – one row per coding unit

- All months in one sheet: a **Month** column and a filter. Closed months are fully coded; people filter on the new month or on "not coded".
- **The row is the level people code on – not always a CJI3 line.** CJI3 shows subcontractors and internal orders as one total, but the team codes the detail:

| Kind of row | Source | Row ID – never changes, this is how last month's codes find their row |
|---|---|---|
| CJI3 line (material, G&A, assets, everything else) | CJI3 | Document Number \| Posting Row \| Fiscal Year |
| Subcontractor **service** | ZSCPRG01 | PO \| Invoice Serial \| Item \| Number \| Line (`#2`, `#3` when the same line is on several WBS rows) |
| Internal-order **breakdown** | ZINTC1 | Order \| Activity Type; where Activity Type is blank (house rent and fuel orders): Order \| Cost Element \| Business Partner; plus the month |
| Difference / adjustment | tool | source + month + what it corrects |

- The rows that explain a CJI3 line **add up to that line**; a difference gets its own row. So the register always ties to CJI3.
- Why this order key: ZINTC1 has no document number, and on the test data about 79 % of its rows (house rent and fuel orders) have no Activity Type.

## 3. The 30 columns

Full list with the **origin of every column**: `Register_columns.xlsx` / `.md`. Origin is one of CJI3 · ZSCPRG01 · ZINTC1 · Master data · Tool · User.

| Block | Columns |
|---|---|
| **Work** (first screen) | Month · Bucket · Part · WBS element · GL · GL description · Description · Amount |
| **Coding** (blue – people type) | PKG · MNL · Cost element code · Include · Status (formula: Coded when PKG, MNL and Cost element code are filled) |
| **Detail** (grouped, can be collapsed) | Source · Posting date · Document type · Document number · Line text · Header text · Material · Qty · Unit · PO · Subcontractor · Service · Order · Order description · Activity type · Business partner |
| **Key** (last column) | Row ID |

The Part is one of Materials · Subcontractors · G&A / Finance · Assets · Internal orders · Excluded (revenue and client deductions).

## 4. The month-to-month cycle and the checks

1. Upload last month's workbook and the new SAP files.
2. The tool keeps the code of every Row ID that is still there.
3. New Row IDs come in empty – the new month, to code.
4. Warnings: a Row ID whose **amount changed**; a Row ID that **disappeared**; the number of rows **without a code** by month (closed months must show 0).
5. Difference to CJI3 = 0.

**Automatic rule checks** – written as tests together with the Register build; all must pass before it is released:

| # | Rule |
|---|---|
| 1 | The Register total equals CJI3, difference 0. |
| 2 | Every Row ID is unique. |
| 3 | Importing the same month twice changes nothing. |
| 4 | Codes people typed are still there after next month's import, also when the SAP rows come in a different order. |
| 5 | A reversed or changed line is flagged, never silently dropped. |

**Built:** the rules are in `src/registercore.js` (the command line adds the files: `src/registerbook.js`), checked by `npm run test:register` on the masked SBAY files.

**In the screens – Steps only** (the live tool is unchanged), agreed by the owner on the mock-up:

- Step 7 **Download register** gives the Register (main button); the many-sheet report workbook stays as a second link.
- Step 1 **Upload** takes last month's coded Register (alone or together with the new SAP files) and keeps it in the data file.
- **A code typed in Excel wins**; step 5 fills blank rows only. Codes read from Excel also count in the tool's own reports.
- **Adjustments go in as their own rows** (Source `Adjustment · …`: pending subcontractor invoice, order not yet settled, VAT, owner material, depreciation out, client deduction), so the sheet totals *To date*. The CJI3 rows alone still tie to CJI3.
- Revenue and client-deduction rows go out with Include = No (`Excluded`).

```
node tools/register.js --cji3 CJI3.xlsx --zscprg01 P.xlsx --zscsrv1 S.xlsx --zintc1 Z.xlsx --prev last.xlsx --out new.xlsx
```

**Agreed by the owner:** when a coded CJI3 line is later explained by order or certificate detail, the detail rows take its codes (only when they add up to it); each is listed as "Codes carried over".

The owner tried the SBAY sample workbook in Excel and reported that it all worked (not yet tested: a workbook saved by Excel coming back for the next month).

**Also agreed (mock-up review):** Status reads `Not in SAP` for a row that left SAP · drop-down lists on MNL (MAT, SUB, LAB, EQU, OTHER) and Include only · a subcontractor service's Description starts with its certificate number. A changed amount or a possible reversal gets a note on its Amount cell (was → now); the next update replaces those notes. A row with Include = No reads `Excluded` and is not counted as uncoded. The look on the mock-up is approved and built (Detail folded, frozen to Amount, filtered to the new month, hover notes on the blue headings).

Other choices made while building, **for the owner to confirm**:

- A row that is no longer in SAP stays, with its codes, at Amount 0 and Source "Not in SAP any more".
- Refused, nothing written: an order or certificate download with nothing for a month the register already has; a copied row; a CJI3 file that misses its own grand total.
- Warnings are in a hidden sheet `Warnings`. "Possible reversal" is a guess from WBS, GL and opposite amount (17 on a normal SBAY month).
- Limits: a chart or picture added to the workbook can stop it from opening. From the command line, adjustments are not in the Register (they are decisions made in the tool).

**Reports.** *Expenses* (items with the same codes added together, by month) and *Indirect* (PKG = Indirect, by head › cost element) are summaries of the Register; both are needed. The Register itself is never grouped, so the stable key is never lost.

## 5. Inputs – the SAP layouts

The tool reads each file **by column title, not by position**, so the order of columns in SAP does not matter.

| SAP file | Gives | Layout (keep / remove, with reasons) | State |
|---|---|---|---|
| CJI3 (FICO2) | every cost line – the truth | `CJI3_layout_columns_FICO2.xlsx` – **35 columns**, sorted Cost Element › WBS Element with subtotals, plus a masked 10-row example | applied and tested: 403 lines, difference 0 |
| ZSCPRG01 | subcontractor services | `ZSC_layout_columns.xlsx` – new layout, keep 41 / remove 25 | the tool reads the old **and** the new titles (full test set 513 passed); not released |
| ZSCSRV1 | PO services: unit, type of works | `ZSC_layout_columns.xlsx` – keep 32 / remove 27 | reads as it is |
| ZINTC1 | order breakdown | – | **layout not reviewed yet** |
| MB52, ZSCD04 | stock; subcontractor deductions | – | as today |

Master data and mapping (document types, GL tree, GL mapping, indirect cost elements, bucket rules with the Part, material groups): `Cost_Register_master_data.xlsx` / `.md`.

## 6. What the tool does today (short)

- A browser tool (one HTML page): https://abdallahatef92.github.io/COST-Register/ (newest release; steps screens at `/steps/`). Source: GitHub `abdallahatef92/COST-Register`.
- It splits every CJI3 line into a **bucket** by rules (document type first, then GL name, then WBS; 26 rules, first match wins), groups the buckets into the **5 parts**, lets the team code **PKG / MNL / cost element**, handles what is not yet in CJI3, and writes reports (Summary, Expenses, Indirect, PKG summary, Cost drivers, Client invoices, Budget, Forecast, PO register) and the register as Excel.
- It already keeps last month's codes when the register is opened again with new SAP files.
- Project rules (CLAUDE.md): a PNG mock-up before any design change · `npm run test:quick` before every release and `npm test` for engine / data-file / export changes · no real SAP files in the repo (masked copies only) · bump `VERSION` and add notes to `app/pwa/whatsnew.json` per release.

## 7. Open points

1. **Confirm** that `Doc. Date` is the certificate date in the new ZSCPRG01 layout (it replaces the empty `Date`).
2. **ZINTC1 layout** – send the export; trim it like CJI3 and check what the tool reads.
3. **Mock-up (PNG)** of the Register sheet for approval, before building.
4. **Build:** the round-trip and the Steps buttons are done (part 4). Still to do: cost element codes pre-filled for Indirect, then Expenses and Indirect from the Register.
5. **Decide:** are Expenses and Indirect extra sheets in the same workbook, or reports in the tool? (Both are needed.)
6. **Cost element name** is read by the bucket rules; to drop it from the CJI3 layout the tool must take the name from the GL tree.
7. **Release:** version bump, What's new notes, `npm test`, build the site.

## Files in `master-data/`

| File | What |
|---|---|
| `Handover.md` | this file |
| `Register_columns.xlsx` / `.md` | the Register's 30 columns and their origin |
| `Cost_Register_master_data.xlsx` / `.md` | master data and mapping |
| `CJI3_layout_columns_FICO2.xlsx` | CJI3 layout |
| `ZSC_layout_columns.xlsx` | ZSCPRG01 and ZSCSRV1 layouts |

Column names, SAP master data and rules only – no project figures. The 10-row example in the CJI3 file has real amounts and dates with names masked.
