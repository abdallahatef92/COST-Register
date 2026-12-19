# Register – the one sheet people code in

One sheet, all months, a Month column and a filter. Codes are kept from month to month by the **Row ID**. Same content as `Register_columns.xlsx`.

## Columns

| # | Group | Column | Filled by | From CJI3 line | From Subcontractor service (ZSCPRG01) | From Order breakdown (ZINTC1) | Note |
|---|---|---|---|---|---|---|---|
| 1 | Work | Month | tool | Posting Date (year-month) | CJI3 posting date of the certificate's document | Year + Month | yyyy-mm; filter here for the new month |
| 2 | Work | Bucket | tool | from the bucket rules | from the bucket rules (Subcontractor) | from the bucket rules (order type) |  |
| 3 | Work | Part | tool | from the bucket (Split step) | Subcontractors | Internal orders |  |
| 4 | Work | WBS element | tool | WBS Element | WBS Element | WBS |  |
| 5 | Work | GL | tool | Cost Element | G/L Acct (or the CJI3 SC GL) | Cost Element |  |
| 6 | Work | GL description | tool | Cost element name | from the GL tree | Cost Element Description |  |
| 7 | Work | Description | tool | Material Description, else Name | Service text (Short Text 1) | Order Description + Activity Type Description | what the row is, for the person coding |
| 8 | Work | Amount | tool | Val/COArea Crcy | SC Work Current Cost | Actual | a CJI3 amount is never changed; branches add up to the CJI3 line they explain |
| 9 | Coding | PKG | you | kept from last month by Row ID | kept by Row ID | kept by Row ID | blue column – people type here |
| 10 | Coding | MNL | you | kept by Row ID | kept by Row ID | kept by Row ID | blue column |
| 11 | Coding | Cost element code | you | kept by Row ID | kept by Row ID | kept by Row ID | blue column; for PKG = Indirect it is the indirect cost element (SF-01 …) – pre-filled from the GL mapping |
| 12 | Coding | Include | you | Yes | Yes | Yes | No = leave the row out of the cost (depreciation, for example) |
| 13 | Coding | Status | tool | Coded / Not coded | Coded / Not coded | Coded / Not coded | a formula: Coded when PKG, MNL and Cost element code are filled |
| 14 | Detail | Source | tool | CJI3 line | Subcontractor service | Order breakdown | which of the three kinds of row this is, plus "Difference" for the rows that make the total tie |
| 15 | Detail | Posting date | tool | Posting Date | CJI3 posting date of the document | 1st of the month |  |
| 16 | Detail | Document type | tool | Document Type | SC |  |  |
| 17 | Detail | Document number | tool | Document Number | DocumentNo (the accounting document of the certificate) |  |  |
| 18 | Detail | Line text | tool | Name | Short Text (certificate text) |  |  |
| 19 | Detail | Header text | tool | Document Header Text |  |  |  |
| 20 | Detail | Material | tool | Material |  |  |  |
| 21 | Detail | Qty | tool | Total quantity | Current Quantity | Total Qty |  |
| 22 | Detail | Unit | tool | Posted unit of meas. | BUn | Activity type UOM |  |
| 23 | Detail | PO | tool | Purchasing Document | Pur. Doc. |  |  |
| 24 | Detail | Subcontractor | tool |  | Supplier / Account Number of Supplier |  |  |
| 25 | Detail | Service | tool |  | Service |  | the level the engineer codes on |
| 26 | Detail | Order | tool | Partner Object |  | Order |  |
| 27 | Detail | Order description | tool | Partner object name |  | Order Description |  |
| 28 | Detail | Activity type | tool |  |  | Activity Type | blank for house rent and fuel orders |
| 29 | Detail | Business partner | tool |  |  | Business Partner | used in the key only where Activity Type is blank |
| 30 | Key | Row ID | tool | Document Number \| Posting Row \| Fiscal Year | PO \| Invoice Serial \| Item \| Number \| Line  (#2, #3 when the same line is on several WBS rows) | Order \| Activity Type  – or Order \| Cost Element \| Business Partner  – plus the month | never changes; this is how last month's codes find their row |

## Row keys

| Kind of row | Row ID (never changes) | Comes from | Must tie |
|---|---|---|---|
| CJI3 line (material, G&A, assets, everything except the two below) | Document Number \| Posting Row \| Fiscal Year | CJI3 | none |
| Subcontractor service | PO \| Invoice Serial \| Item \| Number \| Line (#n if repeated) | ZSCPRG01 (certificates) | the amounts of the services of a document add up to the CJI3 SC lines of that document; a difference gets its own row |
| Order breakdown | Order \| Activity Type; where blank: Order \| Cost Element \| Business Partner; with the month | ZINTC1 | rows with the same key and month are added together; a settlement ZINTC1 does not explain stays as a CJI3 line |
| Difference / adjustment | Source + month + what it corrects | the tool | makes the register tie: the difference to CJI3 must be 0 |
