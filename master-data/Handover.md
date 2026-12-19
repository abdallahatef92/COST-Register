# Cost Register Tool – hand-over

For a colleague who takes over. Part 1 says what the tool does today. Part 2 says what we agreed to build next. Part 3 lists what is open.
All figures come from the project's SAP files; **CJI3 is the single source of truth and the difference to CJI3 must be 0.**

---

## Part 1 – What the tool does today

**Purpose.** A cost register for SAP PS/CO projects. It reads the monthly SAP files, splits every CJI3 line into a bucket, lets the team code the cost (PKG, MNL, cost element), and gives the reports. It runs in the browser (one HTML page) and can write the register as an Excel file.

**Link.** https://abdallahatef92.github.io/COST-Register/ (newest release). The new "steps" screens: `/steps/`. Source: GitHub `abdallahatef92/COST-Register`.

### The SAP files it reads

| File | What it gives | Required |
|---|---|---|
| **CJI3** (layout FICO2) | Every actual cost line of the project – the truth | yes |
| **MB52** | Stock / material detail | optional |
| **ZSCPRG01** | Subcontractor certificates, by service | optional |
| **ZSCSRV1** | PO service list: unit, type of works, supplier | optional |
| **ZSCD04** | Subcontractor deductions | optional |
| **ZINTC1** | Internal-order charges: equipment, fuel, fleet, house rent | optional |

The tool reads each file **by column title**, not by position, so the order of columns in SAP does not matter. Only CJI3 is needed to start; the others add detail.

### How a CJI3 line gets its bucket

1. Document type first: SC (subcontract), WA (goods issue → Material), AF (depreciation), RV (billing → revenue), ZY (accrual reversal → the bucket of the line it reverses); UE / ZB / MD / HT are opening balances and keep their bucket.
2. Then the GL name, then the WBS (payroll GLs on a WBS ending `.IN-02-1` go to G&A).
3. A line with a material number is Material; spare parts and main / consumable material without one are Other direct cost.
4. Equipment, Fleet and House rent hold internal-order settlements only; without an internal order a line goes to G&A.
5. Nothing fits → Unclassified.

The 26 rules in order are in `master-data/Cost_Register_master_data.xlsx` (sheet *Bucket rules*); they are also in `src/rules.js`.

### Buckets and the 5 parts

Buckets: Material · Subcontractor · Subcontractor deductions · Other direct cost · Labor · Equipment / fuel · Fleet / transportation · House rent · Asset depreciation · G&A · Revenue · Unclassified.

The "Split" screen groups them into 5 parts that add up to the CJI3 total: **Materials** · **Subcontractors** · **G&A / Finance** (G&A, Labor, Other direct cost) · **Assets** · **Internal orders**. Revenue and client deductions are *Excluded* (not cost).

### What people do in it

- **Code**: PKG (package), MNL (material / subcontract / labour / equipment), cost element. Indirect items are pre-filled from the GL mapping.
- **Adjust**: decide what is not yet in CJI3 (certificates approved but not posted, unsettled order charges, depreciation excluded, owner-supplied material).
- **Reports**: Summary, **Expenses** (every item by month with its codes), **Indirect** (PKG = Indirect, by head › cost element), PKG summary, Cost drivers, Client invoices, Budget, Forecast, PO register.
- **Export**: the whole register as one Excel file.
- **Month to month**: the tool keeps last month's codes when the register is opened again with the new SAP files (matched by a stable key).

### The month in short

1. Upload the new SAP files. 2. Tie the register to CJI3 (difference 0). 3. Check the Split: no unmapped lines. 4. Adjust. 5. Code what is new. 6. Reports. 7. Download the register.

### Rules of the project (CLAUDE.md)

Show a PNG mock-up and ask before any design change · run `npm run test:quick` before every release, `npm test` for engine / data-file / export changes · never commit real SAP files (masked copies only, `tools/mask-sap.js`) · bump `VERSION` and add 2–4 notes to `app/pwa/whatsnew.json` per release · format with `npm run format`.

---

## Part 2 – What we agreed to build

### The idea

People work in **Excel**. The tool is a helper: it collects the SAP files, does the mapping and hands back **one Excel file with one coding sheet called Register**. Next month the same file comes back with the new SAP files: the tool keeps the codes, adds the new rows and warns about what changed.

### One sheet, one row per coding unit

- One sheet, all months, a **Month** column and a filter. Closed months are fully coded; people filter on the new month.
- The coding level is **not always a CJI3 line**. CJI3 shows subcontractors and internal orders as one total, but the team codes the detail:
  - **Subcontractors** are coded by **service** (from ZSCPRG01).
  - **Internal orders** are coded by the **order breakdown** (from ZINTC1), one order can split into 5–6 rows.
  - **Everything else** is coded per CJI3 line.
- The rows of a document always add up to the CJI3 line they explain, so the difference to CJI3 stays 0. A difference gets its own row.

### The Row ID (never changes – this is how last month's codes find their row)

| Kind of row | Row ID |
|---|---|
| CJI3 line | Document Number \| Posting Row \| Fiscal Year |
| Subcontractor service | PO \| Invoice Serial \| Item \| Number \| Line (a `#2`, `#3` is added when the same line is on several WBS rows) |
| Order breakdown | Order \| Activity Type; where Activity Type is blank (house rent and fuel orders): Order \| Cost Element \| Business Partner; plus the month |
| Difference / adjustment | the tool, per source and month |

Reason for the order key: ZINTC1 has no document number, and on the test data about 79 % of its rows (house rent and fuel orders) have no Activity Type.

### Columns of the Register (30)

Full list with the origin of each column: `master-data/Register_columns.xlsx` / `.md`. In short:

- **Work** (first screen): Month · Bucket · Part · WBS element · GL · GL description · Description · Amount.
- **Coding** (blue, people type): PKG · MNL · Cost element code · Include; **Status** is a formula (Coded when the three codes are filled).
- **Detail** (grouped, can be collapsed): Source · Posting date · Document type · Document number · Line text · Header text · Material · Qty · Unit · PO · Subcontractor · Service · Order · Order description · Activity type · Business partner.
- **Key**: Row ID, last column.

Origin of each column is one of CJI3 · ZSCPRG01 · ZINTC1 · Master data · Tool · User.

### Reports

**Expenses** and **Indirect** stay as they are today: summaries of the Register where rows with the same codes are added together. The Register itself is never grouped, so the stable key is never lost.

### Checks the tool must do when the file comes back

- A code is kept for every Row ID that is still there.
- New Row IDs come in empty (to code).
- A Row ID whose **amount changed** is flagged; a Row ID that **disappeared** is flagged.
- Count of rows without a code, by month – closed months must show 0.
- Difference to CJI3 = 0.

---

## Part 3 – Where we are and what is open

### Done

- **Master data** for the project: `master-data/Cost_Register_master_data.xlsx` (and `.md`) – 6 sheets: Document types (54 SAP types + the tool's meaning + bucket) · GL tree (260 GLs) · GL mapping (bucket, G&A group, indirect cost element) · Indirect cost elements · Bucket rules (with the Part) · Material groups. Blue = bucket mapping, green = indirect.
- **SAP layouts trimmed** (columns to keep and to remove, with reasons):
  - CJI3 FICO2: `master-data/CJI3_layout_columns_FICO2.xlsx` – 35 columns in a working order, with a 10-row masked example. Tested on a real export: 403 lines, difference to CJI3 = 0. Subtotals work on Cost Element › WBS Element.
  - ZSCPRG01 (new layout) and ZSCSRV1: `master-data/ZSC_layout_columns.xlsx`.
- **The tool reads the new ZSCPRG01 layout** as well as the old one (`src/subcontract.js`; a column empty in a file hands over to the next title, so an empty `Date` falls back to `Doc. Date`). Full test set: 513 passed, 0 failed. Not released yet (no version bump).
- **Register columns and row keys** written down: `master-data/Register_columns.xlsx`.

### Open

1. **Confirm** that `Doc. Date` is the certificate date in the new ZSCPRG01 layout (it replaces `Date`, which is empty).
2. **ZINTC1 layout**: do the same as for CJI3 – send the current export, trim it, check what the tool reads.
3. **Mock-up** (PNG) of the Register sheet for approval – the standing rule is a mock-up before any design change.
4. **Build**: write the Register sheet, read the codes back by Row ID, test two months in a row (codes stay, new rows empty, difference 0, changed and missing rows flagged). Then Expenses and Indirect read from it.
5. **Cost element name** is read by the bucket rules; removing it from the CJI3 layout would need the tool to take the name from the GL tree.
6. **Subtotal on WBS Element** (instead of Object) in the CJI3 layout works on the tested file.
7. **Release**: bump `VERSION`, add the What's new notes, run `npm test`, build the site.

### Files in this folder (`master-data/`)

| File | What |
|---|---|
| `Cost_Register_master_data.xlsx` / `.md` | Master data and mapping |
| `CJI3_layout_columns_FICO2.xlsx` | CJI3 layout: keep / remove, example |
| `ZSC_layout_columns.xlsx` | ZSCPRG01 (new layout) and ZSCSRV1: keep / remove, check |
| `Register_columns.xlsx` / `.md` | The Register's 30 columns and their origin |
| `Handover.md` | This file |

Everything in this folder is column names, SAP master data and rules – no project figures. The 10-row example in the CJI3 file has real amounts and dates with names masked.
