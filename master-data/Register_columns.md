# Register – columns and their origin

One sheet, all months, a Month column and a filter. Origin: CJI3 · ZSCPRG01 (subcontractor services) · ZINTC1 (order breakdown) · Master data · Tool (rules) · User (typed). Same content as `Register_columns.xlsx`.

| # | Group | Column | Origin | Note |
|---|---|---|---|---|
| 1 | Work | Month | CJI3 · ZSCPRG01 · ZINTC1 | yyyy-mm; filter here for the new month |
| 2 | Work | Bucket | Tool | from the bucket rules |
| 3 | Work | Part | Tool | from the bucket (Split step) |
| 4 | Work | WBS element | CJI3 · ZSCPRG01 · ZINTC1 |  |
| 5 | Work | GL | CJI3 · ZSCPRG01 · ZINTC1 |  |
| 6 | Work | GL description | Master data | from the GL tree |
| 7 | Work | Description | CJI3 · ZSCPRG01 · ZINTC1 | material, service or order text – what the row is |
| 8 | Work | Amount | CJI3 · ZSCPRG01 · ZINTC1 | branches add up to the CJI3 line they explain |
| 9 | Coding | PKG | User | kept from last month by Row ID |
| 10 | Coding | MNL | User | kept by Row ID |
| 11 | Coding | Cost element code | User | for PKG = Indirect, pre-filled by Tool from the GL mapping |
| 12 | Coding | Include | User | No = leave the row out of the cost |
| 13 | Coding | Status | Tool | Coded when PKG, MNL and Cost element code are filled |
| 14 | Detail | Source | Tool | CJI3 line · Subcontractor service · Order breakdown · Difference |
| 15 | Detail | Posting date | CJI3 |  |
| 16 | Detail | Document type | CJI3 |  |
| 17 | Detail | Document number | CJI3 · ZSCPRG01 |  |
| 18 | Detail | Line text | CJI3 · ZSCPRG01 |  |
| 19 | Detail | Header text | CJI3 |  |
| 20 | Detail | Material | CJI3 |  |
| 21 | Detail | Qty | CJI3 · ZSCPRG01 · ZINTC1 |  |
| 22 | Detail | Unit | CJI3 · ZSCPRG01 · ZINTC1 |  |
| 23 | Detail | PO | CJI3 · ZSCPRG01 |  |
| 24 | Detail | Subcontractor | ZSCPRG01 |  |
| 25 | Detail | Service | ZSCPRG01 | the level the engineer codes on |
| 26 | Detail | Order | CJI3 · ZINTC1 |  |
| 27 | Detail | Order description | CJI3 · ZINTC1 |  |
| 28 | Detail | Activity type | ZINTC1 | blank for house rent and fuel orders |
| 29 | Detail | Business partner | ZINTC1 | key only where Activity Type is blank |
| 30 | Key | Row ID | Tool | never changes: CJI3 = Document \| Posting Row \| Year · service = PO \| Serial \| Item \| Number \| Line · order = Order \| Activity Type (or Cost Element \| Partner) \| month |
