# CivicRecur implementation roadmap

**Decision requested** — Approve a bilingual, browser-first water-service prototype for three Madhya Pradesh districts, with evidence-linked findings, local officer actions and a server-only Gemini integration. Architecture approval unlocks local implementation. Publishing and deployment require a separate decision.

The workspace was empty on 1 December 2026, including hidden files. It had no Git repository, existing application, fixtures or test results. All timings, thresholds and dataset sizes below are planning targets.

## What a judge should be able to do

Open the public demo without an account. Select a district where reports of interrupted water supply are rising. Read the Hindi and English reports on different dates, inspect a closure followed by a reopening, and see which statements support a suspected service failure. Accept or dispute the finding, assign a preventive check to a team and record what would count as completion. The displayed numbers should change when the underlying records or actions change.

This follows PS-04's emphasis on recurring service issues, resolution quality and prevention. The organizers suggest one department and three to five districts for a potential pilot. Our demonstration uses invented water-service reports labeled **Synthetic demo** for Bhopal, Indore and Sehore. District names provide geographic context. Government records, participation and field outcomes would each require independent evidence. [Official PS-04 brief and judging framework](https://www.devlinkhub.in/events/promptwar-x-delinkhub#problem-statement)

## Build order after approval

The windows below are elapsed time budgets for two contributors in the eight-hour format. Each handoff has a visible exit condition. Detailed ownership is in [TASKS.md](TASKS.md).

| Priority and window | Deliverable | Exit condition |
| --- | --- | --- |
| P0 · 0:00–0:45 | Agree input, evidence and action contracts. Hand-author the first event sequence in both languages, including an unrelated report. Reserve separate evaluation cases. | Both contributors use the same typed example, expected counts and dataset version. |
| P0 · 0:45–2:15 | Build one end-to-end prevention case with the bundled data. Normalize records, group one issue, open its evidence and record one action. Start the dashboard from that working path. | A reviewer can trace an action back to two independent dated reports with the network disconnected after load. |
| P0 · 2:15–4:15 | Add CSV/JSON import and redaction, the full bilingual symptom vocabulary, duplicate review, district ranking, week comparisons and resolution checks. | A fresh file changes the findings. Reimport, a different service failure and a missing reporting window produce the expected distinct outcomes. |
| P0 · 4:15–5:45 | Integrate bounded Gemini generation for curated synthetic evidence. Review a real output, record provenance and ship the local rules path for every eligible dataset. Finish feedback and action transitions. | A reviewer can identify the source of each hypothesis. Removing the key or rejecting the output still leaves a usable investigation and action. |
| P0 · 5:45–7:15 | Freeze thresholds, run the held-out evaluation, import/privacy and failure tests, and keyboard/mobile checks. Fix failures in the core journey. | The acceptance ledger has observed values, denominators, failed cases and environment details. |
| P0 · 7:15–8:00 | Rehearse the three-minute demo and import an unseen fixture. Check production build, repository size, secret hygiene and free-tier eligibility locally. | A clean build and a release decision with outstanding risks. Public URL and remote checks stay pending until release authorization. |
| P1 · only after P0 | Time-box an offline embedding comparison if the bilingual test exposes a specific gap. | A reproducible comparison justifies a change, or the MVP keeps its documented baseline. |

If time tightens, keep all fourteen acceptance areas and cut breadth. Use one department, four symptom families, a ranked district table, one reviewed Gemini example and one action per finding. Speech input, a geographic basemap, a vector database, general-purpose chat, shared accounts and model training can wait. A judge should reach evidence and a preventive action before seeing an evaluation chart.

## Where the design is weakest

| Weakness | Practical improvement and how to check it |
| --- | --- |
| Matching “पानी” and “water” could group every issue together. Negation or a new paraphrase can reverse the meaning. | Match service **and** a specific symptom, retain negation, abstain on ambiguous text and show matched concepts. Measure cross-language and hard-negative cases separately. |
| Multiple submissions can imitate an outbreak. Districts with more reporting can dominate the ranking. | Separate replayed rows, distinct tickets and distinct reporting days. Show the window and denominator, flag missing coverage, and describe hotspots as observed counts. |
| Fluent explanations can turn repeated symptoms into an invented cause. | Link each proposed cause to excerpts from separate dates, include a competing explanation or uncertainty and name a field check. A reviewer must be able to reject a citation that fails to support the claim. |
| A free-text name or address can survive redaction in either script. | Drop extra columns, preview locally, quarantine flagged rows and keep imports off the network. Use only curated synthetic evidence for Gemini. Redaction risk remains even after pattern checks. |
| Synthetic labels can reward memorization. Closing an action can be mistaken for solving the issue. | Hold out independently written incident families, publish errors and slice sizes, and score action closure separately from subsequent repeat reports. Outcome attribution needs field follow-up. |
| Anonymous shared writes and inference would expose user data or exhaust quota. | Store demo actions per browser, disclose that scope, and reserve generation for an operator. Judges can use a reviewed response or a labeled local fallback without credentials. |

## Kaggle decision

**Keep Kaggle off the MVP critical path.** At the proposed 500-row ceiling there are at most 124,750 unordered pairs before blocking. The local Victus can be benchmarked directly. More GPU memory changes experiment throughput. Any improvement in cross-language matching must come from the representation and show up on the same held-out examples.

If baseline errors justify the experiment, compare the local bilingual concepts against frozen multilingual MiniLM sentence vectors. Keep the district blocking, cohorts and cluster scoring fixed. Try the CPU or RTX 2050 first. Use one available free Kaggle T4 if encoding time impedes the comparison. The offered second T4, TPU and larger RAM do not solve the labeling problem. Use only authored synthetic cases, pin the model revision and keep weights, notebooks with outputs and bulk vectors out of Git. Kaggle provides notebook accelerators subject to availability. The candidate encoder produces 384-dimensional sentence vectors. [Kaggle notebook documentation](https://www.kaggle.com/docs/notebooks) · [Sentence Transformers model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

The adoption rule in [ACCEPTANCE.md](ACCEPTANCE.md#optional-embedding-experiment) requires a measured cross-language gain, checks for false merges and a path that works on fresh imports within the existing privacy, size and latency budgets. A gain limited to precomputed demo vectors belongs in the evaluation report. This planning pass supplies no benchmark result.

## Release decision

Use [ARCHITECTURE.md](ARCHITECTURE.md) for the operating boundaries and [ACCEPTANCE.md](ACCEPTANCE.md) for sign-off. Keep work in this workspace, use one local branch after approval and leave global system and Git settings alone. At release sign-off, verify a personal, non-commercial Vercel Hobby project, a free-tier-only Gemini project and a public repository below 10 MB. The eventual submission needs a public project link, a public repository and a brief description. Verify the production domain in a signed-out browser after separate authorization. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Official submission checklist](https://www.devlinkhub.in/events/promptwar-x-delinkhub#problem-statement)
