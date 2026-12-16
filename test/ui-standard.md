# UI standard – one look for the whole tool

The owner decided this on 12 Dec 2026, after the first consistency audit (55 screens). The consistency auditor (`.claude/agents/ui-consistency-auditor.md`) checks every screen against this file. A screen that differs from it is a finding.

## Layout

- **Sheet tabs on every step, like Files.** No side menu, except the role menu (owner, 14 Dec 2026): with a role picked, the left menu holds that role's cycle and reports, and the tabs show only the part's own pages. The step's pages are tabs under the title; look-ups go at the right of the tab row. The tab row wraps at narrow widths and nothing is hidden.
- **Title = step name + tab name**, e.g. "Reports · Cost Analysis", with a one-line subtitle that changes with the tab.
- **A plain figure strip under every title**: a small grey label over a bold value; "Difference to CJI3 0.00 ✓" in green.
- **A link to another step opens it as a pop-up page** (one Undo bar). Back closes it.

## Tables

- **Header**: light grey (#F3F5F8), dark text, a ▾ filter on every column.
- **One toolbar row**: Search on the left › choices (pills) › on the right: rows · Columns · Fit · ⇩ Export this table. "Clear filters" shows only while a filter is on.
- **One total row**: "Σ Total" at the bottom, kept on screen. Every table with amounts has one.
- **Numbers**: right-aligned; negatives red with a real minus (−); no decimals except on tie-out screens.
- **Dates**: 31 Oct 2026 (long) · Oct-26 (month).

## Colours

- **One colour = one bucket everywhere**, using the Summary colours. Red is only for errors and "To code"; gold is only for the cut month. GL list bands are neutral grey.
- **How an item is coded** uses the same names and colours on Code, Month and everywhere else: Previous report #4F46E5 · Hand coded #DB2777 · By item #16A34A · Mapping rules #0284C7 · To code / Left #F59E0B. On Code the **Status** column shows ✓ Previous report · ✓ By item · ✓ Hand coded · ● Left (owner, calm design 15 Dec 2026).

## One name per thing

| Thing                                 | Name                                                                                                                    | Not                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Lines without a code                  | To code (the count, the step) · Left (the Status of one row)                                                            | Not coded, Not coded yet, backlog, Open                     |
| Codes from last month                 | Previous report                                                                                                         | From earlier coding                                         |
| A line you coded by itself            | Hand coded (its Status) · Transaction lines (the way, on Code)                                                          | By hand, Hand-coded, typed over                             |
| An item coded once, for all its lines | By item (the way and its Status) · the report keeps the name Unique list                                                | Unique list (as a way), from its item                       |
| Lines no rule catches                 | Unmapped lines                                                                                                          | Unclassified, Lines with no bucket                          |
| Cost element                          | Cost element ("Cost el." only in narrow columns)                                                                        | Cost ele…                                                   |
| Buckets                               | Material · Subcontractor · Sub. deductions · Labor · Equipment · Fleet · G&A                                            | Materials, Labour, Fleet / transportation, Equipment / fuel |
| Not yet in SAP                        | Pending                                                                                                                 | Not in CJI3 yet, Waiting                                    |
| Leave out / put in                    | Leave out / Add                                                                                                         | Taken out, Excluded, Don't add, Count as cost               |
| Steps                                 | Files · Split · Adjust · Code · Reports · Export                                                                        | Data adjustment, Coding, Actual                             |
| Project overall steps (16 Dec 2026)   | Upload · CJI3 summary · Split & buckets · Adjust · Code · Reports · Download register                                   | Upload SAP files, Close & export, The 5 parts               |
| Totals row                            | Σ Total                                                                                                                 | TOTAL, Total                                                |
| Excel                                 | Export to Excel (whole register) · Export this table · Download register (only as the name of Project overall's step 7) | Export this page, Download (alone), Print A3                |
| Cut date                              | Cut date                                                                                                                | CUT, Cut off Date, cut month                                |
| Currency                              | LE                                                                                                                      | EGP                                                         |

- **Second level = a row of small tabs** under the sheet tabs, the same on every step: Code's ways – How: Previous report · Transaction lines · By item, with their count, no number and its rule pages, Reports' pages inside each group.
- **Adjust**: tabs Decisions · Pending invoices · Orders not settled · Owner material · Asset depreciation · Client deductions · Adjustment lines, each with a badge showing what is still to decide.
- **Reports**: 6 group tabs (Overview · Analysis · PO register · Client invoices · Budget · Forecast). Each group's pages are small tabs under it.
- **Division colours (owner, 14 Dec 2026).** Colour-blind safe (Paul Tol muted + light), every Division of the project gets one, given in code order so it keeps its colour. A material group row takes its Division's colour.
- **Generic words.** No "My" in labels: Home, Files, Cycle, Reports – the tool works the same for every role.
