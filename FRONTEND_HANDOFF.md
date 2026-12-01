# CivicRecur frontend handoff

Antigravity owns the dashboard components, styling, navigation and accessible forms. Replace the small demonstration renderer in [src/main.tsx](src/main.tsx) with your App. Import browser functions and types from [src/foundation.ts](src/foundation.ts). The implementation covers water, electricity, roads and sanitation in Bhopal, Indore and Sehore. Citizen intake and status lookup are optional. The public experience requires no login or API key.

## Run locally

Use Node 24.12+ and the pinned pnpm. On Windows PowerShell use `pnpm.cmd` if script execution is restricted. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Use `pnpm typecheck`, `pnpm test`, `pnpm evaluate` and `pnpm build` for verification. `pnpm preview` serves the built client. The build uses Rollup's portable WASM package. It adds no browser dependency.

## Connect the overview and detail views

```ts
import { loadDemo, analyzeInWorker, resolveFinding } from '../foundation.ts';

const dataset = loadDemo();
const analysis = await analyzeInWorker(dataset);
const issue = analysis.alerts[0] ?? analysis.clusters.find(c => c.recurring);
const finding = issue ? await resolveFinding(dataset, analysis, issue.id) : null;
```

The demo contains 45 explicitly synthetic tickets. The default 28-day window contains 42. Render counts from the analysis on every dataset or date change. Pass an AbortSignal as the third argument to `analyzeInWorker(dataset, asOf, signal)` and cancel superseded requests. Show loading and error states. `analyzeDataset(dataset, asOf?)` is the synchronous entry point used by tests and the server.

| Component | Contract and behavior |
| --- | --- |
| Dataset header | Show `DEMO_LABEL` or `IMPORT_LABEL` from `dataset.origin`, selected dates and declared coverage. The dataset version scopes evidence IDs and actions. |
| District overview | `analysis.hotspots` ranks observed recurring tickets. Show total tickets and reporting days alongside rank. `analysis.alerts` contains qualifying clusters. The trend object includes both weeks' counts, direction and coverage. Unknown coverage suppresses alerts. |
| Issue detail | Use `memberIds` to join to `analysis.complaints[].id`. A cluster groups one known district, department and symptom. Two distinct reporting dates in 28 days establish recurrence. Render unmatched tickets too. `classification.matched`, `reason` and `details` explain the bilingual rule result. `semanticSimilarity(left, right)` returns cosine similarity of weighted concepts, not a probability. |
| Duplicate review | Distinct tickets retain their IDs and count toward volume. `duplicates.exact` and `near` are pair totals. Show `pairs` as examples and respect `truncated` after 200. Near candidates share a symptom and context, are at most one day apart and score at least 0.85. |
| Urgency | Render `urgency.level` with its `reasons`. A covered increase of at least two reporting days over the prior week, with at least three recent days, is emerging. Emerging plus an explicit reopening gives priority. Any recurrence, reopening or emerging signal gives watch otherwise. All other groups are routine. These indications guide inspection. |
| Findings | Call `resolveFinding`. A null result means insufficient recurring evidence. Render observation, hypothesis, alternative, uncertainty, verification and the source. Each evidence ID opens its full redacted ticket. Approved AI results include review and model provenance. Render all content as text. |
| Resolution | Show the ticket's closure note category, reopening evidence and days to first closure. Use `resolutionByArea` or `summarizeResolutions(filteredTickets)` for district/department summaries. Missing history is unknown. Generic closure notes and reopening are signals for human review. |
| Evaluation | Load `await loadEvaluation()` on demand. Display class support, TP/FP/FN and precision, recall and F1, plus language slices and error IDs. The 34 labeled examples are synthetic, authored separately from the demo and scored without service hints. This measures department classification only. |

Implement the officer journey from district to finding to action. Use the English/Hindi labels in `departmentLabels` and `issues[symptom].label`. Preserve original wording, label known Hindi excerpts with `lang="hi"`, and provide visible focus, keyboard-accessible evidence links, narrow-screen layout, accessible status announcements and text equivalents for charts.

## Import contract

Use `await previewFile(file)` or `previewImport(text, 'csv' | 'json')`. CSV accepts headers and quoted fields. JSON accepts an array of flat objects. Use UTF-8, at most 1 MiB, 500 rows and 1,000 code points per narrative or note. Required string fields are `ticket_id`, `reported_on` (YYYY-MM-DD), `district` and `text`. Optional strings are `service`, `language`, `status`, `first_closed_on`, `first_reopened_on` and `resolution_text`. Language accepts hi/en/mixed/unknown and documented aliases in the parser. Status accepts open/closed/reopened/unknown and common Hindi/English aliases. Reopen dates require an ordered closure date.

Show the redacted preview, input/replay/rejected counts, replacements and safe row diagnostics. A fatal error preserves the active dataset. Commit valid rows only on explicit user action with `commitImport(preview, coverage)`, where coverage is null or a user-declared inclusive `{from, through}`. Cancel discards the preview. Matching source-ID replays collapse. Conflicting snapshots quarantine the entire ID group. Imported data gets a fresh local version regardless of claims in the file. Keep file contents, records and imported workflows in tab memory. Redaction is best effort. Unmarked personal details may remain visible on the importing device.

## Interventions and measured outcomes

Load `const {state, persistence} = loadWorkflow(dataset)`. Functions return a new state. Store it in React and call `saveWorkflow(dataset, previous, next)` after a change. Handle saved, memory, unavailable and conflict results. On conflict reload before reapplying the user's edit. Use `clearWorkflow` for a device reset. Demo state persists in this browser. Replacing or reloading a local import ends its session.

- `recordFeedback(state, analysis, {clusterId, decision, reason, on})` records the latest accept/dispute/insufficient decision. Use the exported `feedbackReasons`. Local feedback is separate from human approval of a public AI artifact.
- `planIntervention(state, analysis, clusterId, createdOn, dueOn)` creates one action with a team role, task and verification measure. Repeating the call can reschedule an unfinished action.
- `advanceIntervention(state, clusterId, 'in-progress', on)` starts it. Complete it with `'completed'`, a date and one of check-completed, issue-persists or follow-up-required. Show validation failures inline.
- `workflowMetrics(state)` returns action closure and feedback acceptance fractions. Every ratio exposes numerator, denominator and nullable value. `analysis.metrics.repeatRate` counts eligible tickets with an earlier same-issue report in the preceding 28 days. Show excluded tickets and lookback coverage.
- `compareAfterIntervention(dataset, state, clusterId, asOf)` compares the fully covered seven days before and after completion, excluding completion day. Null means the comparison is unavailable. Counts are observational. Closing an intervention provides no evidence by itself of complaints prevented.

## Server contract and human approval

The Root-Cause Intelligence screen calls same-origin POST /api/analysis with datasetVersion and clusterId. Vite serves this route in dev and preview, and Vercel serves api/analysis.ts. Enable it with server-only GEMINI_ENABLED=true and GEMINI_API_KEY on a free-tier project. The server rebuilds the canonical synthetic evidence and returns a pending candidate. The screen verifies the evidence digest before display. Officer approval here applies to field verification in the current session. Persistent publication uses the separate operator workflow below. The private function is `POST /api/hypothesis`. The public dashboard reads the reviewed bundle through `resolveFinding`. Keep all imports and browser controls away from the operator endpoint. The function accepts JSON with exactly `datasetVersion` and `clusterId`, a 2 KiB limit and an independent bearer credential. Only recurring clusters from the bundled demo are eligible. Browser-origin requests are rejected. The server reconstructs the evidence packet and calls the fixed Gemini model with a six-second deadline. A successful generation returns `{mode: 'pending-human', candidate, evidence}`. A provider failure returns `{mode: 'rule-based', reason, finding}`. Boundary errors use 400/401/403/404/405/413/415/503 and a safe error code.

Use `pnpm hypothesis list` to list eligible cluster IDs. For operator use on a confirmed free-tier project, supply the blank variables in [.env.example](.env.example) via ignored `.env.local`. Generate with `pnpm hypothesis generate Bhopal/water/low-pressure`. The CLI uses the same handler locally. Candidate files stay under ignored `private/`. A human uses `pnpm hypothesis approve Bhopal/water/low-pressure` to inspect the reports and attest interactively before bundling an artifact. Rebuild after approval. Rotate credentials in the server environment and leave generation disabled when idle. The per-instance cooldown is not a global quota.

The model can select only supplied IDs from distinct dates. The application supplies the quotations. The resolver checks dataset and analysis context, the evidence digest, model, prompt version and human review metadata. Human review assesses whether the proposed mechanism follows from the evidence. The registry starts empty and the bundled demo uses real rule-based findings until an approved artifact exists.
