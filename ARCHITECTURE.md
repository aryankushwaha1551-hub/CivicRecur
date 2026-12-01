# CivicRecur architecture proposal

**For approval · 1 December 2026.** One React/Vite/TypeScript application, one bounded Vercel Node function and one dataset in the browser at a time. The public workflow runs on a signed-out device. An operator can generate a Gemini hypothesis from versioned synthetic evidence. An imported file gets the same local analysis and evidence-linked intervention workflow.

## Data flow and trust boundaries

```mermaid
flowchart TD
    D[Versioned synthetic records] --> N[Validate and normalize in browser]
    U[CSV or JSON on device] --> P[Local redaction and review]
    P --> N
    N --> C[Canonical tickets and duplicate flags]
    C --> S[Bilingual concepts and issue clusters]
    S --> H[District counts, alerts and closure signals]
    S --> E[Select dated evidence and local hypothesis]
    H --> W[Officer dashboard]
    E --> W
    O[Operator with separate credential] --> F[Vercel function with server-side key]
    D --> F
    F --> G[Gemini structured output]
    G --> V[Validate citations and review meaning]
    V --> A[Small versioned synthetic hypothesis artifact]
    A --> W
    W --> T[Feedback, preventive action and follow-up measure]
```

The public app serves the reviewed artifact with the static demo. Selecting a different issue, dataset version or evidence set invalidates the match. An operator explicitly regenerates and reviews an artifact before bundling it. Judges can inspect its source, model, date and records. No public page needs the operator credential. All import processing and all writes from the public UI stay on the device.

| Boundary / proposed paths | Responsibility and reason |
| --- | --- |
| `src/domain/` | Shared TypeScript contracts and runtime schemas for tickets, analysis, evidence, actions and API results. Pure modules run in the browser, Node and tests. |
| `src/ingest/` | Bounded UTF-8 CSV parser with quoted-field support, JSON parser, field validation, identifier remapping and privacy preview. Reuse a small CSV library. Avoid spreadsheet execution and hand-rolled CSV splitting. |
| `src/analysis/` | Deterministic normalization, taxonomy, matching, aggregation, closure checks and template findings. One shared analysis entry point feeds UI, offline evaluation and server evidence selection. |
| `src/ui/`, `src/workflow/` | Responsive views and device-local state. UI consumes domain results and sends typed feedback/action events. Keep analysis logic out of components. |
| `data/demo/`, `data/reviewed/` | Versioned synthetic records, coverage interval and small reviewed Gemini results. Gold labels for evaluation live outside the app import graph. |
| `api/hypothesis.ts`, `server/` | One Node function and its private adapter. Reconstruct an allowlisted cluster from bundled records, bound the request and validate outputs. Keep the adapter out of Vite's client imports. |
| `eval/`, `tests/` | Independent labels, replayable fixtures, metrics and security, browser and accessibility checks. Ship a small measured summary to the evaluation view when available. |

### Input and lifetime

CSV has one header row and one ticket snapshot per row. JSON is an array of objects using the same flat fields. Accept UTF-8 with an optional BOM, at most 1 MiB, 500 rows, 1,000 Unicode code points per narrative or resolution note. Enforce byte and row limits before analysis. Preserve Hindi vowel signs and original redacted wording alongside normalized matching text.

| Field | Meaning and validation |
| --- | --- |
| `ticket_id`, `reported_on`, `district`, `text` | Required opaque source identifier, valid calendar date (`YYYY-MM-DD`, local civil day in India), district and nonblank narrative. Map configured Hindi/English district aliases. A valid unconfigured district becomes “Other / unmapped” and stays out of location clusters and rankings. |
| `service`, `language` | Optional. Canonicalize supported water-service aliases. Unknown services remain visible for review. Infer an omitted service only from strong taxonomy terms. Language accepts Hindi, English, mixed or unknown. Any script-based guess is labeled a guess. |
| `status`, `first_closed_on`, `first_reopened_on`, `resolution_text` | Optional. Status enum is open, closed, reopened or unknown, including documented aliases. Dates describe the first closure and first subsequent reopening. Validate supplied chronology in ticket order, allowing same-day events. An explicit reopened status is evidence even without dates. Show missing or contradictory history for review. |

Stage each file as a replacement dataset. Reject unreadable or oversize files, malformed structure, duplicate headers and missing required columns. For row errors, show safe row numbers, field names and counts, then allow explicit acceptance of valid rows. Cancel preserves the active dataset. Preserve valid reports whose coverage or classification is unknown. A coverage start/end supplied in the UI declares the interval known to be represented by the file. Leave it unknown by default.

Discard extra fields including names and contact columns. Normalize Devanagari digits for detection and mask phone numbers, emails, government-ID-like numbers and recognized address/name patterns in both narratives and resolution notes. Flag suspect residual text or a narrative reduced to placeholders. Exclude flagged rows until corrected and revalidated locally. Show only redacted preview and generated evidence IDs. Map source ticket IDs to dataset-scoped opaque display IDs in memory. Discard raw parser buffers and the source-ID map after reconciliation. Present imports as **Local import · provenance unverified** even if the file claims to be synthetic. No analytics beacons, external fonts, geocoders or remote translations.

### What gets counted

1. **Replayed row.** Repeated source ID and identical normalized source fields count once. Compare before dropping identifiers or masking values, in transient memory. Conflicting snapshots for the same ID quarantine the whole ID group and explain the conflict. There is no silent last-row-wins update.
2. **Exact and near duplicates.** Distinct tickets with equal normalized meaningful text, district, service and date are exact-copy candidates. For near copies, block on a known district/service and dates within one day, including cross-language pairs. Use weighted Jaccard overlap of canonical bilingual detail tokens and character trigrams for residual wording. Require a common specific symptom, compatible polarity, at least one shared meaningful detail beyond the symptom and a tuned similarity threshold. Ignore placeholders. Expose the reason and both records. Keep distinct IDs in volume and make repeat/alert counts resistant to same-day copies.
3. **Recurring issue.** Map Hindi/English phrases into shared symptom and context concepts. Start with supply interruption, low pressure, leakage and water discoloration. Score sparse concept vectors against bilingual symptom prototypes by cosine similarity. Preserve negation and meaningful qualifiers. Require a minimum score and margin over the runner-up, tune on development cases and version the settings. Group assigned tickets by district, service and symptom. Unknowns and ambiguous assignments stay inspectable. Within a 28-day inclusive window, mark a group recurring at two distinct reporting dates. This describes recurrence at district/service granularity. A shared asset or complainant cannot be inferred.
4. **District hotspot and alert.** Rank districts by distinct tickets assigned to recurring groups in the selected 28 days. Show raw ticket count, distinct dates and total district tickets beside it. Break ties by district name. For each issue compare distinct reporting days in the seven days ending on the as-of date with the previous seven. Trigger when recent days are at least three and the increase is at least two days. Use zero as a valid prior count only with declared complete coverage of both weeks. Otherwise show “insufficient coverage.” Anchor the demo to its declared end date and imports to the selected covered-through date, or latest record for descriptive counts. Display the dates explicitly.
5. **Resolution quality.** Label a closure note “missing,” “generic” (versioned bilingual boilerplate) or “contains detail.” Flag reopened tickets from explicit reopened status or valid closure/reopen history. Display the exact source field and distinguish a new ticket about the same symptom from a reopened ticket. Missing history is unknown. A detailed note alone cannot establish repair quality. For an earlier as-of date, use only events dated on or before that day. Label an undated status as a current snapshot and exclude it from historical event counts.

For example, “नल में पानी का दबाव कम है” and “the tap has low pressure” should share a symptom. “पानी गंदा है” should fall in the discoloration group. A repeat low-pressure report a week later can strengthen a recurring finding even when the two reports fail the near-copy test. These are illustrative synthetic phrases. At the input ceiling, bounded pairwise comparisons within blocks avoid an index, queue or vector database. Precompute features per ticket and benchmark the largest block.

### Hypotheses, evidence and preventive actions

Select up to six representative redacted records across dates for a recurring group. Require at least two distinct ticket IDs on different dates. Each proposed hypothesis carries a short observation, a tentative mechanism, evidence references (ticket ID and verbatim excerpt), uncertainty, a verification step, and a suggested preventive action with owner role and follow-up measure. The UI resolves excerpts from the dataset. Keep officers able to open the full redacted context. When the reports support only a symptom, show that observation and the information needed to investigate its cause.

For example, several reports may describe missed scheduled supplies. A defensible next step is to compare the reported dates with the supply roster. A repair order for a failed pump would need separate evidence. Templates use only the detected symptom, actual excerpts and a curated check. Label the source **Rule-based suggestion**, **Reviewed Gemini hypothesis**, or **Insufficient evidence**. Avoid invented confidence percentages or disciplinary recommendations.

**Server contract.** A maintainer-only `POST /api/hypothesis` accepts only a dataset version and an allowlisted synthetic cluster key. Require a server-configured operator bearer credential independent of the Gemini key. Disable generation when either credential or the explicit enable flag is absent. Keep both credentials server-only, out of `VITE_*`, URLs, logs, errors and Git. Public production can leave generation disabled. An operator can exercise the identical handler locally and save a candidate for review. There is no anonymous inference endpoint, browser upload endpoint or shared feedback endpoint.

Enforce method, authorization, JSON content type, 2 KiB request cap, strict schema and membership before inference. Send at most six clipped synthetic excerpts (240 code points each) and their opaque IDs as untrusted data, with a fixed instruction and response schema. Pin `gemini-3.1-flash-lite`, bound output to 1,024 tokens and abort after eight seconds without automatic retry. No tools or external grounding. Fail closed on an invalid input, permission failure or provider outage. Return a bounded status/reason code with no sensitive payload. Use the free-tier project only. Google's pricing lists free-tier data use for product improvement. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) · [Google key handling](https://ai.google.dev/gemini-api/docs/api-key)

Validate returned fields, lengths, cluster membership, citation dates and exact excerpt substrings. Reject unknown IDs, unsupported counts and directive or unsafe content. Require a reviewer to check whether each cited passage actually supports the wording, that alternatives are acknowledged and that the proposed check is proportionate. Store only approved output with model ID, prompt version, dataset version, analysis version and a digest of the evidence packet. Serve it only on a matching packet. A timeout, throttling, missing key, invalid response, missing artifact or stale digest falls back to local evidence and a visible source label. The public workflow never waits for model availability. [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output)

### Dashboard and state

| View | Officer decision |
| --- | --- |
| Overview | Choose a district and period, inspect ranked recurring counts and see why an alert fired. Give chart data a table equivalent. Display an always-visible dataset label and date window. |
| Issue detail | Inspect distinct dates, exact/near-copy flags, resolution signals, competing explanations and cited source text. Filtering, empty results and unknowns must be explicit. |
| Feedback and actions | Accept, dispute or mark evidence insufficient with a structured reason. Create one action per dataset version and cluster, with team role, due date, verification measure and planned/in progress/completed state. Require completion date and a structured verification outcome. Repeated saves update that same action. |
| Import and evaluation | Preview redaction and validation counts, replace or clear the local dataset, see evaluation denominators, error examples and which method produced each result. |

Use semantic HTML with system fonts that support Devanagari, keyboard-visible focus, language tags on known-language excerpts, readable tables and a narrow-screen reading order. Keep demo feedback and actions in versioned browser storage, with a clear-device control. Store only structured fields and synthetic IDs. Imported records, feedback and actions live in tab memory and expire on reload or replacement. Show those lifetimes in the UI. If storage is blocked or full, continue in memory and disclose the loss of persistence. Display actions as local reviewer input. A browser cannot establish an officer's identity or synchronize a department.

### Platform and future boundaries

Use Vite static output and Vercel Hobby for the non-commercial demo. Keep the production alias public and check it signed out at release. Free quota exhaustion must leave the bundled workflow usable whenever the static site is reachable. Freeze dependency versions in the pnpm lockfile. Keep model weights, raw imports, dependencies, generated builds and secret files outside tracked Git content. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel deployment protection](https://vercel.com/docs/deployment-protection)

The MVP uses an explainable, bounded bilingual taxonomy. Fresh imports run through the same matcher as demo data. Dense embeddings are an offline candidate subject to [the evaluation gate](ACCEPTANCE.md#optional-embedding-experiment). Multi-department inference, longitudinal shared storage and authenticated officer identity are separate design decisions for an approved pilot.
