# GrievanceIQ — Independent Architecture Review

**Reviewer:** Senior Engineering Reviewer (Antigravity, Claude Opus 4.6 Thinking)
**Date:** 1 December 2026
**Scope:** PLAN.md, ARCHITECTURE.md, ACCEPTANCE.md, TASKS.md reviewed against the PS-04 problem statement (PromptWar × DevLinkHub).
**Purpose:** Identify gaps, risks and improvement opportunities before implementation begins. Prioritize a working, deployable MVP within the 8-hour build window.

> [!IMPORTANT]
> This review does **not** modify any planning document or code. Findings are recommendations for the architecture owner to triage.

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Missing Problem-Statement Requirements](#1-missing-problem-statement-requirements)
3. [Architectural Weaknesses](#2-architectural-weaknesses)
4. [Security and Privacy Vulnerabilities](#3-security-and-privacy-vulnerabilities)
5. [Unnecessary Complexity](#4-unnecessary-complexity)
6. [AI Hallucination Risks](#5-ai-hallucination-risks)
7. [Performance Bottlenecks](#6-performance-bottlenecks)
8. [Deployment Compatibility Issues](#7-deployment-compatibility-issues)
9. [UI/UX and Accessibility Weaknesses](#8-uiux-and-accessibility-weaknesses)
10. [Differentiation Opportunities](#9-differentiation-opportunities)
11. [Priority Action Matrix](#priority-action-matrix)
12. [Recommended MVP Cuts](#recommended-mvp-cuts)

---

## Executive Summary

The architecture is **unusually thorough** for a hackathon submission. It demonstrates strong awareness of privacy, provenance, evaluation rigour and bilingual NLP challenges. However, it over-engineers several areas that compete with the 8-hour build window, and it **under-serves multiple requirements** that judges will expect from PS-04 — most notably automated complaint routing/classification, citizen-facing intake, conversational AI, and multi-department coverage. The plan's decision to restrict the demo to one department (water supply) in three districts is pragmatic for time, but that trade-off must be surfaced in the README and pitch.

**Overall risk:** The team delivers a metrologically impressive but feature-narrow prototype that scores poorly on problem-statement alignment and AI integration depth — the two highest-weight judging criteria.

---

## 1. Missing Problem-Statement Requirements

### F-01 · Automated Classification and Departmental Routing — **Critical**

**Gap:** PS-04 explicitly requires AI-powered classification of grievances into categories (Water, Sanitation, Roads, Electricity, etc.) and smart routing to the correct department. The architecture restricts itself to water supply only and performs no routing whatsoever.

**Impact:** Judges evaluate problem-statement alignment as a top criterion. Single-department coverage reads as incomplete.

**Recommendation:**
- Add at minimum a **classification step** that categorises incoming complaints into 4–5 departments (Water, Sanitation, Roads, Electricity, Other) even if only the Water pipeline has the full analytics pathway.
- Display the classified category prominently. Route misclassified complaints to a "needs manual review" queue.
- This can be done with a lightweight keyword/rule taxonomy + a Gemini fallback, reusing the existing bilingual concept-matching infrastructure.

---

### F-02 · Citizen-Facing Complaint Submission — **Critical**

**Gap:** The architecture is entirely officer/analyst-facing. There is no mechanism for a citizen to file a new grievance. PS-04 envisions an end-to-end system from citizen intake to resolution.

**Impact:** Judges expect to see the full lifecycle. A system that only analyses pre-existing CSVs looks like a BI dashboard, not a grievance redressal system.

**Recommendation:**
- Add a simple **complaint submission form** (text area, district selector, category selector, optional photo upload) that writes to the in-browser dataset.
- This is ~30 minutes of UI work and dramatically improves perceived completeness.
- Mark new submissions as "Citizen · Unverified" with appropriate provenance.

---

### F-03 · Sentiment and Urgency Analysis — **High**

**Gap:** PS-04 expects sentiment/urgency scoring to prioritise critical grievances. The architecture performs no sentiment analysis.

**Impact:** Missing a specifically called-out feature.

**Recommendation:**
- Add a simple urgency flag based on keyword detection (e.g., "emergency", "dangerous", "health hazard", "आपातकाल", "खतरनाक") in both languages.
- Optionally use Gemini to score urgency on a 3-tier scale (Low / Medium / Critical) for the evidence packet.
- Display urgency badges on the dashboard cards.

---

### F-04 · Conversational AI / Status Tracking Chatbot — **Medium**

**Gap:** PS-04 mentions a chatbot for citizens to check complaint status. No conversational interface exists in the architecture.

**Impact:** This is a "nice to have" that many competitors will implement. Missing it reduces differentiation.

**Recommendation:**
- **MVP path:** Skip the chatbot but add a simple **status lookup by ticket ID** (search bar on the citizen view). This addresses the intent with minimal effort.
- **Stretch goal:** A minimal Gemini-powered conversational widget for natural-language status queries.

---

### F-05 · Multi-Department and Geographic Coverage — **Medium**

**Gap:** The problem statement suggests 3–5 districts across multiple departments. The architecture covers only 3 districts and 1 department.

**Impact:** Narrow scope, but the PLAN.md acknowledges this trade-off. Must be clearly justified in the demo.

**Recommendation:**
- Keep water-service depth as the showcase, but add skeleton data for 1–2 more departments (e.g., Electricity, Roads) to demonstrate that the classification pipeline is extensible.
- Display them in the dashboard even if analytics depth is lighter.

---

### F-06 · SLA Tracking and Officer Accountability — **Medium**

**Gap:** PS-04 expects resolution time tracking and officer performance metrics. The architecture tracks action status but not elapsed resolution time against SLA targets.

**Impact:** Competing teams will likely show SLA dashboards.

**Recommendation:**
- Compute `days_to_resolution = first_closed_on - reported_on` for resolved tickets.
- Display average resolution time per district/department.
- Flag tickets exceeding a configurable SLA threshold (e.g., 7 days).

---

### F-07 · Predictive / Trend Analytics — **Low**

**Gap:** PS-04 mentions predictive analytics and seasonal forecasting. The architecture has alerts but no forward-looking predictions.

**Impact:** Predictive analytics is hard to do honestly with synthetic data. The existing alert system partially covers this.

**Recommendation:**
- Rebrand the existing 7-day-vs-7-day comparison as a "Trend Indicator" with directional arrows (↑ increasing, ↓ decreasing, → stable).
- Add a one-line "Forecast" statement like "If current trend continues, X complaints expected next week" using simple linear projection.
- Explicitly label as a heuristic projection, not ML prediction.

---

## 2. Architectural Weaknesses

### A-01 · Over-Reliance on Browser-Side Processing — **High**

**Problem:** All analysis runs client-side in the browser. At 500 rows with pairwise comparisons within blocks, this may cause UI thread blocking, especially on judges' mid-range devices.

**Impact:** A frozen browser during demo is catastrophic.

**Recommendation:**
- Move the analysis pipeline into a **Web Worker** from day one, not "only if measured blocking warrants it" as currently stated.
- The 500-row ceiling should include a progress indicator.
- Pre-compute demo data analysis and ship the results statically; run analysis only for imports.

---

### A-02 · No Database / Persistent Backend — **High**

**Problem:** All state lives in browser memory/localStorage. Feedback and actions are per-browser and ephemeral. This is architecturally honest but limits the demo.

**Impact:** A judge switching browsers or clearing storage loses all officer actions. It doesn't demonstrate a real-world-viable architecture.

**Recommendation:**
- For the MVP, this trade-off is acceptable if **clearly disclosed** in the UI and pitch.
- Consider adding a lightweight **Vercel KV** or **Vercel Postgres** (free tier) for action persistence if time permits. This would dramatically improve the pilot-readiness narrative.
- At minimum, add an **export actions as JSON** button so work isn't truly lost.

---

### A-03 · Gemini Model Version Pinning to Non-Existent Model — **High**

**Problem:** ARCHITECTURE.md pins `gemini-3.1-flash-lite`. As of the knowledge cutoff, this model identifier may not exist on the free tier. The latest available free-tier models are in the `gemini-2.5-flash` family.

**Impact:** A non-existent model reference will cause runtime failure of the AI pipeline.

**Recommendation:**
- Verify the exact model identifier available on the Google AI Studio free tier at build time.
- Use `gemini-2.5-flash` or whichever model is confirmed available.
- Add a model fallback chain: try the pinned model, fall back to any available flash model.

---

### A-04 · Single Vercel Function Architecture — **Medium**

**Problem:** Only one serverless function (`/api/hypothesis`) exists. This creates a bottleneck if additional server-side features are needed.

**Impact:** Low for MVP, but adding classification or chatbot endpoints later means rearchitecting.

**Recommendation:**
- Structure the `api/` directory to easily accommodate multiple functions from the start (Vercel automatically routes `api/*.ts` to individual functions).

---

## 3. Security and Privacy Vulnerabilities

### S-01 · Client-Side Redaction is Insufficient — **High**

**Problem:** PII redaction happens in-browser before analysis. If a user's JavaScript is compromised or they inspect DevTools, raw PII is accessible in memory before redaction.

**Impact:** For a demo with synthetic data this is acceptable, but the architecture claims privacy-by-design.

**Recommendation:**
- Acknowledge this limitation explicitly: "Client-side redaction protects against accidental display and storage, not against a malicious client operator."
- For a production pilot, redaction should happen server-side before data reaches the client.

---

### S-02 · Operator Bearer Token Lacks Rotation/Expiry — **Medium**

**Problem:** The server-side operator credential is a static bearer token. No rotation, rate limiting, or expiry mechanism is described.

**Impact:** If the token leaks (e.g., accidentally committed), it cannot be invalidated without redeployment.

**Recommendation:**
- Use Vercel environment variables (already planned) but add a note about token rotation procedure.
- Add server-side rate limiting: max 10 requests per minute per IP for the hypothesis endpoint.
- For MVP: acceptable as-is since the endpoint is operator-only.

---

### S-03 · No CSRF/CORS Configuration Mentioned — **Medium**

**Problem:** The Vercel function doesn't mention CORS or CSRF protections.

**Impact:** The endpoint could be called from any origin.

**Recommendation:**
- Restrict CORS to the production domain only.
- Validate the `Origin` header server-side.

---

### S-04 · localStorage Data Not Encrypted — **Low**

**Problem:** Actions and feedback in localStorage are stored as plain JSON.

**Impact:** Anyone with physical access to the browser can read officer actions. Acceptable for a demo.

**Recommendation:**
- Document the limitation. No change needed for MVP.

---

## 4. Unnecessary Complexity

### C-01 · Evaluation Protocol is Over-Scoped for an 8-Hour Hackathon — **Critical**

**Problem:** ACCEPTANCE.md defines 14 acceptance criteria, an oracle fixture, 48+ labeled held-out pairs, cross-language slices, macro-F1 gates, detection delay metrics, and a full evaluation protocol. This is PhD-thesis-level evaluation rigour that will consume hours of the build window.

**Impact:** Time spent on evaluation infrastructure is time not spent on features judges can see and interact with.

**Recommendation:**
- **For the 8-hour build:** Reduce to 5–6 core acceptance checks (C01, C02, C04, C05, C09, C11). Run them manually.
- Ship the evaluation protocol as a "Future Work" section in the README.
- Build the oracle fixture but skip the held-out evaluation pipeline entirely for MVP.
- **Priority inversion:** A working, deployed app with 6 passing manual checks beats a broken app with 14 automated checks.

---

### C-02 · Near-Copy Detection is Over-Engineered — **High**

**Problem:** The near-copy detection system uses weighted Jaccard overlap of canonical bilingual detail tokens and character trigrams with tuned similarity thresholds, polarity checks, and cross-language blocking. This is a research project, not an MVP feature.

**Impact:** High implementation effort, diminishing returns. Exact-copy detection handles the most common case.

**Recommendation:**
- **MVP:** Implement exact-copy detection (identical normalized text + same date + same district). Flag these in the UI.
- **Stretch:** Simple cosine similarity on TF-IDF bigrams if time permits.
- Drop character trigrams, polarity checks, and tuned thresholds for the initial build.

---

### C-03 · Bilingual Taxonomy is Over-Specified — **High**

**Problem:** The concept-matching system specifies cosine similarity on sparse concept vectors against bilingual symptom prototypes with margin-over-runner-up requirements. This requires careful tuning that the 8-hour window doesn't support.

**Impact:** If the matcher is poorly tuned, it produces worse results than simple keyword matching.

**Recommendation:**
- **MVP:** Use a **keyword dictionary** mapping Hindi and English terms to symptom categories. This is deterministic, debuggable, and fast.
- Store the dictionary in a versioned JSON file.
- Reserve the cosine-similarity approach for the optional embedding experiment.

---

### C-04 · Coverage-Aware Alert Logic is Over-Complicated — **Medium**

**Problem:** The alert system has complex rules around declared coverage, partial coverage, zero-prior handling, and coverage-dependent triggering. This is admirable rigour but adds implementation surface.

**Impact:** Edge cases in coverage logic are likely to produce bugs under time pressure.

**Recommendation:**
- **MVP:** Simple rule — alert if ≥3 complaints in the last 7 days AND count increased vs. prior 7 days. Show raw counts.
- Drop the coverage-declaration requirement for MVP. Add it as a refinement.

---

### C-05 · Two-Agent Ownership Model Adds Coordination Overhead — **Medium**

**Problem:** TASKS.md defines a split-ownership model between Codex and Antigravity with 12 sequential tasks and strict handoff gates. For an 8-hour hackathon, this coordination overhead is significant.

**Impact:** Handoff delays between agents could consume 30–60 minutes of the build window.

**Recommendation:**
- Merge the task list into 6–7 parallelisable work items.
- Let each agent own vertical slices (full feature including UI) rather than horizontal layers.
- Reduce handoff gates to "interface contract agreed" and "feature done."

---

### C-06 · Optional Embedding Experiment Should Be Explicitly Deferred — **Low**

**Problem:** The embedding experiment (multilingual MiniLM comparison) is marked optional but occupies significant planning space and mental bandwidth.

**Impact:** Risk of scope creep if the team reaches P1 time.

**Recommendation:**
- Remove from the active plan entirely. Add a one-line note: "Deferred to post-hackathon."
- Do not include any embedding infrastructure in the codebase.

---

## 5. AI Hallucination Risks

### H-01 · Gemini May Fabricate Causal Links — **Critical**

**Problem:** The architecture asks Gemini to generate hypotheses about root causes from symptom reports. Even with citation requirements, LLMs routinely fabricate plausible-sounding causal chains that cannot be verified from the input data.

**Impact:** A judge who spots a fabricated cause-effect claim will heavily penalize the submission.

**Recommendation:**
- **Constrain Gemini output to structured summaries only:** "These N reports from dates X–Y describe symptom Z in district D." Do not ask for causal hypotheses.
- Let the **officer** propose causes and next steps, with Gemini providing a structured summary of the evidence.
- If generating hypotheses, always present them as "Possible interpretation (AI-generated, requires verification)" with a prominent warning banner.
- The existing citation-validation system is good — keep it.

---

### H-02 · Hindi Text Understanding is Unreliable in Flash-Lite Models — **High**

**Problem:** Smaller/cheaper Gemini models have weaker Hindi comprehension. Structured output in Hindi may contain transliteration errors, wrong verb forms, or misunderstood negation.

**Impact:** Incorrect Hindi processing undermines the bilingual value proposition.

**Recommendation:**
- Test Hindi inputs against `gemini-2.5-flash` specifically before committing to a model.
- For the keyword-based taxonomy (MVP path), Hindi accuracy is deterministic and verifiable.
- Keep Gemini's role to English-language summaries with Hindi excerpts quoted verbatim.

---

### H-03 · "Reviewed Gemini Hypothesis" Label May Create False Confidence — **Medium**

**Problem:** The label "Reviewed Gemini hypothesis" implies human validation, but in practice the reviewer is an AI agent (Antigravity). Users may trust it as human-reviewed.

**Impact:** Misleading provenance attribution.

**Recommendation:**
- Label as "AI-generated summary (automated review)" unless a human actually reviewed it.
- Add a footnote: "This summary was generated by Gemini and checked by an automated system. It has not been verified by a domain expert."

---

## 6. Performance Bottlenecks

### P-01 · Pairwise Comparison Within Blocks at 500 Rows — **High**

**Problem:** Even with district/service blocking, a single popular block could contain 200+ tickets, yielding ~20,000 pairwise comparisons. With bilingual concept scoring per pair, this could take seconds on a low-end device.

**Impact:** Slow import experience on the judge's machine.

**Recommendation:**
- **Web Worker** (see A-01) with progress reporting.
- Pre-compute concept vectors once per ticket, then compare vectors (fast) rather than recomputing per pair.
- Add a circuit breaker: if a block exceeds 100 tickets, use only exact-copy detection and flag the block as "too large for near-copy analysis."

---

### P-02 · 250 KiB JS Budget May Be Tight — **Medium**

**Problem:** React + Vite + charting library + bilingual dictionaries + analysis logic = likely exceeds 250 KiB compressed.

**Impact:** Build failure at the packaging check stage, causing last-minute scrambling.

**Recommendation:**
- Track bundle size from the first build.
- Use lightweight charting (e.g., lightweight SVG, no D3/Recharts if avoidable).
- Code-split the analysis module and evaluation view.
- Adjust the budget to 350 KiB if needed — judges care about load speed, not arbitrary byte counts.

---

### P-03 · First Contentful Paint with Full Demo Dataset — **Low**

**Problem:** Loading and analysing the demo dataset on page load could delay first meaningful paint.

**Impact:** Minor — demo data is small. But worth monitoring.

**Recommendation:**
- Ship pre-computed demo results as static JSON. Load raw data lazily for drill-down only.

---

## 7. Deployment Compatibility Issues

### D-01 · Vercel Hobby Limits — **High**

**Problem:** Vercel Hobby has a 10-second function execution limit and 1 MB response size limit. The 8-second Gemini timeout plus processing overhead may exceed the function limit.

**Impact:** Hypothesis generation fails intermittently in production.

**Recommendation:**
- Reduce Gemini timeout to **6 seconds** to leave 4 seconds for overhead.
- Add explicit timeout handling that returns a partial/cached result rather than a 504.
- Test the production function with a cold start scenario.

---

### D-02 · Free-Tier Gemini API Quota — **Medium**

**Problem:** Free-tier Gemini has rate limits (e.g., 15 RPM, 1M tokens/day for flash models). If multiple judges or testers hit the endpoint simultaneously, quota exhaustion is likely.

**Impact:** AI features break during judging.

**Recommendation:**
- **Cache the generated hypothesis** at build time and serve it statically. Only the operator-triggered regeneration path needs live API access.
- Display a clear message on quota exhaustion: "AI analysis temporarily unavailable. Showing rule-based analysis."
- The existing graceful-degradation design is good — just ensure the fallback UX is polished.

---

### D-03 · GitHub Repository Size Limit (10 MB) — **Low**

**Problem:** With careful management this should be fine, but synthetic datasets, evaluation fixtures, and screenshots could accumulate.

**Impact:** Low if managed.

**Recommendation:**
- Add a CI/pre-commit check for repo size.
- Keep all generated outputs in `.gitignore`.

---

## 8. UI/UX and Accessibility Weaknesses

### U-01 · No Citizen-Facing Experience — **Critical**

**Problem:** (See F-02) The entire UI is officer-facing. A citizen has nothing to interact with.

**Impact:** PS-04 is about citizen grievance redressal. An officer-only tool misses half the story.

**Recommendation:**
- Add a simple citizen landing page: complaint form + status lookup.
- Even a mock/static version dramatically improves the demo narrative.

---

### U-02 · Hindi/English Language Toggle UX Not Specified — **High**

**Problem:** The architecture mentions bilingual support but doesn't specify how users switch languages or whether the UI itself is bilingual (not just the data).

**Impact:** Judges may expect a Hindi UI, not just Hindi data processing.

**Recommendation:**
- Add a language toggle (EN | हिं) in the header.
- At minimum, translate key UI labels (Dashboard, Actions, Submit, Status) to Hindi.
- Keep English as default; Hindi as a toggle. Full i18n is out of scope for MVP.

---

### U-03 · Dashboard Information Density — **Medium**

**Problem:** The dashboard has four views (Overview, Issue Detail, Feedback/Actions, Import/Evaluation). The evaluation view is irrelevant to a judge's first impression.

**Impact:** Judges have ~3 minutes. Every click to reach the value proposition is a risk.

**Recommendation:**
- **Landing page should be the Overview dashboard** with the most compelling district, pre-selected.
- One click to drill into an issue. One more click to take action.
- Hide the Import and Evaluation views behind a "Developer" or "Advanced" toggle.
- The 3-click-to-action rule: complaint → analysis → action.

---

### U-04 · Mobile Responsiveness Priority — **Medium**

**Problem:** The architecture mentions responsive design and 320px support, but the dense dashboard will be hard to use on mobile.

**Impact:** Judges may test on phones.

**Recommendation:**
- Prioritize **desktop-first** for the demo. Ensure mobile doesn't break (readable, scrollable) but don't optimise for touch.
- Tables should horizontally scroll, not wrap.

---

### U-05 · Screen Reader and Accessibility Over-Specification — **Low**

**Problem:** C11 requires axe audit with zero serious violations, screen-reader smoke test, 4.5:1 contrast ratios, etc. This is excellent practice but costly for a hackathon.

**Impact:** Time drain if treated as a hard gate.

**Recommendation:**
- Run axe once at the end. Fix critical/serious violations only.
- Skip the screen-reader smoke test for MVP. Document it as planned.
- Use semantic HTML from the start (this is free and covers most axe rules).

---

## 9. Differentiation Opportunities

### D-01 · Evidence-Linked Findings are a Strong Differentiator — **Leverage**

**Strength:** Most competitors will build generic CRUD apps with a Gemini chatbot bolted on. The evidence-chain from "citizen complaint → pattern detection → cited hypothesis → officer action → verification" is genuinely novel for a hackathon.

**Action:** Make this the centrepiece of the demo. The 3-minute pitch should walk through one full cycle.

---

### D-02 · Honest AI Labeling is Unusual and Impressive — **Leverage**

**Strength:** Labeling AI-generated content with provenance, uncertainty, and reviewer attribution is rare in hackathon projects. Judges who value responsible AI will notice.

**Action:** Highlight this in the README and pitch: "Every AI-generated finding is labeled with its source, cited evidence, confidence level, and review status."

---

### D-03 · Add a Heatmap Visualization — **Quick Win**

**Opportunity:** Most PS-04 submissions will show tables. A simple **district heatmap** (even a styled table with colour-coded cells, not a geographic map) showing complaint intensity would be visually striking.

**Action:** Use conditional background colours on the district ranking table. Red = hot, green = cool. 15 minutes of CSS.

---

### D-04 · Real-Time Trend Animation — **Quick Win**

**Opportunity:** Show a simple animated counter or sparkline showing "complaints this week vs. last week" per district.

**Action:** A small SVG sparkline component. 30 minutes.

---

### D-05 · WhatsApp-Style Complaint Interface — **Medium Effort, High Impact**

**Opportunity:** Instead of a form, present the citizen complaint interface as a **chat-style UI** where they describe their problem in natural language (Hindi or English) and the system extracts the category, district, and urgency. This directly addresses the chatbot requirement.

**Action:** A simple chat bubble UI + Gemini API call to extract structured fields from free text. ~1 hour of work.

---

### D-06 · Export/Report Generation — **Quick Win**

**Opportunity:** Add a "Generate PDF Report" or "Export Dashboard as CSV" button for officer use. Competitors rarely think of this.

**Action:** Use `window.print()` with a print stylesheet, or export table data as CSV. 15–30 minutes.

---

## Priority Action Matrix

| Priority | ID | Finding | Effort | Impact |
| --- | --- | --- | --- | --- |
| **Critical** | F-01 | Add multi-department classification | 1–2 hours | Addresses top judging criterion |
| **Critical** | F-02 | Add citizen complaint form | 30 min | Completes the user story |
| **Critical** | C-01 | Reduce acceptance criteria to 6 | 0 (planning) | Frees 2+ hours of build time |
| **Critical** | H-01 | Constrain Gemini to summaries, not causal claims | 0 (design) | Prevents hallucination penalties |
| **Critical** | U-01 | Citizen-facing landing page | 30 min | Addresses missing UX |
| **High** | F-03 | Add urgency/sentiment scoring | 30 min | Addresses PS-04 requirement |
| **High** | A-01 | Use Web Worker for analysis | 1 hour | Prevents UI freeze |
| **High** | A-03 | Verify Gemini model identifier | 15 min | Prevents runtime failure |
| **High** | C-02 | Simplify near-copy to exact-copy for MVP | 0 (simplification) | Saves 2+ hours |
| **High** | C-03 | Use keyword dictionary instead of concept vectors | 0 (simplification) | Saves 1+ hour, more reliable |
| **High** | D-01 | Reduce Gemini timeout to 6 seconds | 0 (config) | Prevents Vercel timeout |
| **High** | U-02 | Add language toggle with key label translations | 1 hour | Bilingual requirement |
| **Medium** | F-04 | Status lookup by ticket ID | 30 min | Addresses chatbot intent |
| **Medium** | F-05 | Add skeleton data for 1–2 more departments | 1 hour | Broadens scope perception |
| **Medium** | F-06 | Add SLA tracking (days to resolution) | 30 min | Officer accountability |
| **Medium** | D-05 | Chat-style complaint interface | 1 hour | High visual impact |
| **Medium** | D-03 | Heatmap/colour-coded district ranking | 15 min | Visual differentiation |
| **Low** | F-07 | Trend indicators with arrows | 15 min | Low effort, nice touch |
| **Low** | D-06 | Export dashboard as CSV / print | 15 min | Quick win |
| **Low** | C-06 | Explicitly defer embedding experiment | 0 (planning) | Removes distraction |

---

## Recommended MVP Cuts

> [!WARNING]
> The current plan attempts to build a research-grade system in hackathon conditions. The following cuts are **strongly recommended** to ship a working, deployed product within 8 hours.

### Cut from MVP

1. **Near-copy detection** — Replace with exact-copy only. Saves ~2 hours of tuning.
2. **Concept-vector cosine similarity** — Replace with keyword dictionary. Deterministic, faster to build.
3. **48-pair held-out evaluation pipeline** — Ship as "Future Work." Manual testing is sufficient.
4. **Coverage-aware alert logic** — Use simple count comparison.
5. **Embedding experiment** — Defer entirely.
6. **Screen-reader smoke test** — Run axe; skip manual SR testing.
7. **Detection delay metrics** — Cut from MVP evaluation.
8. **Preventive-action closure rate metric** — Cut from MVP evaluation.

### Add to MVP

1. **Citizen complaint form** (30 min)
2. **Multi-department classification** (1–2 hours)
3. **Language toggle with Hindi labels** (1 hour)
4. **Urgency badges** (30 min)
5. **Colour-coded district ranking** (15 min)
6. **Status lookup** (30 min)

### Net Effect

- **Cut:** ~6–8 hours of engineering work removed
- **Add:** ~4 hours of high-impact features
- **Result:** A deployed, feature-complete MVP that addresses all major PS-04 requirements with 1–2 hours of buffer for bugs and polish

---

## Final Recommendation

```mermaid
flowchart LR
    A["Citizen submits\ncomplaint (Hindi/EN)"] --> B["AI classifies &\nroutes to dept"]
    B --> C["Pattern detection\n& deduplication"]
    C --> D["District dashboard\nwith alerts"]
    D --> E["Officer reviews\nevidence-linked findings"]
    E --> F["Assign action &\ntrack resolution"]
    F --> G["Citizen checks\nstatus"]
```

The architecture's greatest strength is the evidence-linked analysis pipeline. Build the demo around this narrative: **citizen files → AI classifies → system detects patterns → officer acts on evidence → resolution tracked**. Every screen the judge sees should reinforce this end-to-end story.

Strip the evaluation scaffolding, simplify the NLP pipeline, add the missing citizen-facing features, and deploy early. A working app with 70% of the planned sophistication beats a broken app with 100% of the planned sophistication every time.

> [!TIP]
> **Demo script priority:** Open with a citizen filing a Hindi complaint → show it auto-classified → switch to officer dashboard → drill into a recurring issue → show evidence chain → assign an action → check status as citizen. This covers every PS-04 requirement in under 3 minutes.
