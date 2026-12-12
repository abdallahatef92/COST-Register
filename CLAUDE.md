# Working agreement – Cost Register Tool

## Roles while we develop

| Role                    | Who                                                | What they do                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Owner**               | Abdallah (cost controller, SAP PS/CO)              | Decides the concept, the design and what ships. Final say.                                                                                                                                  |
| **Developer**           | Claude                                             | Builds, tests against the SBAY files, ties totals to CJI3, bumps the version, commits.                                                                                                      |
| **Consistency auditor** | Agent `ui-consistency-auditor` (`.claude/agents/`) | Looks at every screen, not the code, and keeps a screen × pattern matrix; flags what is missing or done a different way on related screens.                                                 |
| **New user**            | Claude, playing an entry-level site/cost engineer  | Has never seen the tool, knows basic SAP words (WBS, PO, GL) but not our concepts (bucket, PKG, MNL, cost element, presets). Opens the release cold and tries the monthly job with no help. |

## Every release (v01, v02 …) is reported in these views

1. **Developer view** – what changed, how it was tested, totals vs CJI3.
2. **New user view** – a cold walkthrough by the new user: where they got stuck, what they misread, what words they did not understand, how long the task took. Findings only; nothing is changed without the owner.
3. **Owner decision** – the open points, asked as multiple choice.

## Standing rules

- Show a PNG mock-up and ask before any design change.
- Before building a design change, quote the request back in one line ("you want X, kept Y — correct?") when the words can be read two ways.
- Every design edit gets a reviewer pass before it is shown: an agent acting as a senior UI/UX reviewer checks the change against the owner's comment and good practice; its findings go in the report. The reviewer checks against `test/ui-checklist.md` and gives its critique score (cognitive load, the 10 heuristics) in the report.
- Every edit gets a workflow-tester pass before it is shown: an agent (Sonnet) walks the monthly job end to end as the new user, with knowledge-management eyes (findability, one name per thing, help where it is needed, a trail and a hand-over), re-runs its re-test checklist and suggests requirements; its findings go in the report.
- Every release that adds or changes a screen gets a consistency-auditor pass: the new screen is added to the matrix and checked against its related screens; differences go in the report.
- Ask questions as multiple choice.
- Follow the owner's files and concepts; keep it simple and consistent.
- CJI3 is the single source of truth; the difference to CJI3 must be 0.
- Test smart: run the tests once per audit cycle – after all the fixes from a review/audit are in – not after each small fix; re-walk only the screens that changed.
- Before every release `npm run test:quick` must pass. The tests run on SBAY only (owner, 5.41); `npm run test:both` adds SUTH when the owner asks. The full set (`npm test`) runs before a release that changes the engine (`src/`, `app/engine-entry.js`), the data file / update code (`24-db.js`, `22-data-log.js`, `22-update-files.js`, `24-start-page.js`) or the export; UI-only releases go out after the quick checks. While working use `npm run test:quick` or `npm run test:only -- <sections>`. A changed number is only accepted with `--update` after the owner agrees the new figure is right.
- The repo is PUBLIC: never commit real SAP files – only masked copies made with `tools/mask-sap.js`.
- Version: `VERSION` file → `out/Cost_Register_Tool_vX.Y.html` (v30 became 3.0, then 3.1, 3.2 …); bump on every release. A release after the full set takes the next number (3.8 → 3.9); a UI-only release after the quick checks adds a digit (3.8 → 3.81, 3.82 …).
- Each release: add 2–4 short user notes on top of `app/pwa/whatsnew.json` (shown in the app's What's new; `npm run build:site` refuses without them).
- Code style: Prettier (`.prettierrc.json`); run `npm run format` after editing – `npm test` refuses unformatted code.

## Deep test (only when the owner asks for "deep test" – never part of a release)

A full UI / user-experience review, as a senior UI manager with SAP PS/CO and cost-control knowledge who opens the tool for the first time.

- Walk every feature in order: start page (empty), open a data file, the 4 month-close steps and every tab, every report, Settings, the ⋯ More menu, export, undo/redo, search and filters, the drawer, folding the menu, a smaller screen.
- Measure on every screen: JavaScript errors, sideways overflow, cut-off text, buttons without a name, small click targets, time to show.
- Check every screen against `test/ui-checklist.md` and give the critique score per screen.
- Report: what works, findings ranked (blocker · major · minor · polish) with the screen, what a cost controller expects instead, and a screenshot; then the owner's decisions as multiple choice. Findings only – nothing is changed without the owner.
