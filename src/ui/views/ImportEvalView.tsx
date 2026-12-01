import { useState } from 'react';
import { BarChart2, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import type { Coverage, Dataset, Department, ImportPreview } from '../../foundation.ts';
import {
  IMPORT_LIMITS,
  commitImport,
  loadEvaluation,
  previewFile,
  previewImport,
} from '../../foundation.ts';
import { Badge } from '../components/Primitives.tsx';
import { deptLabel, formatPct, type UiLang } from '../labels.ts';

type EvalReport = Awaited<ReturnType<typeof loadEvaluation>>;

export function ImportEvalView({
  dataset,
  uiLang,
  onCommitDataset,
  onResetDemo,
}: {
  dataset: Dataset;
  uiLang: UiLang;
  onCommitDataset: (next: Dataset) => void;
  onResetDemo: () => void;
}) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [pasteFormat, setPasteFormat] = useState<'csv' | 'json'>('csv');
  const [pasteText, setPasteText] = useState('');
  const [declareCoverage, setDeclareCoverage] = useState(false);
  const [covFrom, setCovFrom] = useState('');
  const [covThrough, setCovThrough] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const [evalReport, setEvalReport] = useState<EvalReport | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const result = await previewFile(file);
    setPreview(result);
  }

  function handlePastePreview(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    const result = previewImport(pasteText, pasteFormat);
    setPreview(result);
  }

  function handleCommit() {
    if (!preview || preview.fatal || preview.complaints.length === 0) return;
    setImportError(null);
    try {
      const coverage: Coverage | null = declareCoverage ? { from: covFrom, through: covThrough } : null;
      const next = commitImport(preview, coverage);
      onCommitDataset(next);
      setPreview(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid coverage or preview');
    }
  }

  async function handleLoadEvaluation() {
    setEvalLoading(true);
    try {
      const report = await loadEvaluation();
      setEvalReport(report);
    } finally {
      setEvalLoading(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'डेटा अपलोड और जाँच' : 'Upload Data & Accuracy'}</h1>
          <p className="page-subtitle">
            Uploaded files stay in your browser tab only, personal details are hidden automatically, and nothing is sent to any server.
          </p>
        </div>
        {dataset.origin === 'local-import' && (
          <button type="button" className="btn btn-primary" onClick={onResetDemo}>
            <RotateCcw size={14} /> Reset to Synthetic Demo
          </button>
        )}
      </header>

      <section className="card stack" aria-label="Local CSV or JSON import">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <div>
            <h2 className="card-title">Upload Your Own CSV or JSON File</h2>
            <p className="card-desc">
              Limits: UTF-8, max {IMPORT_LIMITS.bytes / 1024} KiB, {IMPORT_LIMITS.rows} rows, {IMPORT_LIMITS.narrative} code points per narrative. Required: <span className="mono">ticket_id, reported_on, district, text</span>.
            </p>
          </div>
          <Badge tone="accent"><ShieldCheck size={13} /> Zero network upload</Badge>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="import-file">Upload CSV or JSON file</label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="input"
              onChange={handleFileChange}
            />
          </div>

          <form className="stack" onSubmit={handlePastePreview} style={{ gap: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label className="field-label" htmlFor="import-paste">Or paste raw CSV / JSON</label>
              <select
                aria-label="Paste format"
                className="select"
                style={{ padding: '4px 8px', fontSize: 12 }}
                value={pasteFormat}
                onChange={e => setPasteFormat(e.target.value as 'csv' | 'json')}
              >
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <textarea
              id="import-paste"
              className="textarea"
              placeholder="ticket_id,reported_on,district,text&#10;T-1,2026-11-10,Bhopal,Low tap pressure in morning"
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" style={{ alignSelf: 'flex-start' }}>
              <Upload size={13} /> Preview Pasted Data
            </button>
          </form>
        </div>

        {importError && (
          <div className="callout callout-error" role="alert">{importError}</div>
        )}

        {preview && (
          <div className="card stack" style={{ background: 'var(--bg-canvas)' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 className="card-title">Redacted Import Preview</h3>
              {preview.fatal && <Badge tone="priority">Fatal: {preview.fatal}</Badge>}
            </div>

            <div className="row" style={{ gap: 16, fontSize: 13.5 }}>
              <span>Input rows: <strong>{preview.inputRows}</strong></span>
              <span>Valid tickets: <strong>{preview.complaints.length}</strong></span>
              <span>Replayed collapsed: <strong>{preview.replayedRows}</strong></span>
              <span>Rejected: <strong>{preview.rejectedRows}</strong></span>
              <span>PII markers masked: <strong>{preview.redactions}</strong></span>
            </div>

            {preview.problems.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="tabular">Row</th>
                      <th>Field</th>
                      <th>Diagnostic Code</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.problems.slice(0, 20).map((p, i) => (
                      <tr key={`${p.row}-${p.field}-${i}`}>
                        <td className="tabular">{p.row}</td>
                        <td className="mono">{p.field}</td>
                        <td className="mono">{p.code}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!preview.fatal && preview.complaints.length > 0 && (
              <div className="stack" style={{ gap: 10 }}>
                <label className="row" style={{ gap: 8, fontSize: 13.5 }}>
                  <input
                    type="checkbox"
                    checked={declareCoverage}
                    onChange={e => setDeclareCoverage(e.target.checked)}
                  />
                  Declare complete calendar coverage interval (required to enable emerging-week alerts)
                </label>
                {declareCoverage && (
                  <div className="row">
                    <div className="field">
                      <label className="field-label" htmlFor="cov-from">From</label>
                      <input id="cov-from" type="date" className="input" value={covFrom} onChange={e => setCovFrom(e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="cov-through">Through</label>
                      <input id="cov-through" type="date" className="input" value={covThrough} onChange={e => setCovThrough(e.target.value)} />
                    </div>
                  </div>
                )}
                <div className="row">
                  <button type="button" className="btn btn-primary" onClick={handleCommit}>
                    Commit {preview.complaints.length} Redacted Tickets
                  </button>
                  <button type="button" className="btn" onClick={() => setPreview(null)}>
                    Cancel Preview
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card stack" aria-label="Classification evaluation">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <div>
            <h2 className="card-title">How Accurate Is Department Sorting?</h2>
            <p className="card-desc">
              Tested on 34 separate synthetic complaints without department hints. Does not measure real-world field accuracy.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleLoadEvaluation} disabled={evalLoading}>
            <BarChart2 size={14} /> {evalLoading ? 'Loading…' : evalReport ? 'Reload Accuracy Report' : 'View Accuracy Report'}
          </button>
        </div>

        {evalReport && (
          <div className="stack" style={{ gap: 16 }}>
            <div className="row" style={{ gap: 12, fontSize: 13 }}>
              <Badge tone="accent">{evalReport.source}</Badge>
              <span>Fixture: <strong className="mono">{evalReport.fixtureVersion}</strong></span>
              <span>Analysis: <strong className="mono">{evalReport.analysisVersion}</strong></span>
              <span>Overall accuracy: <strong>{evalReport.correct}/{evalReport.samples} ({formatPct(evalReport.correct / evalReport.samples)})</strong></span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Department</th>
                    <th className="tabular">Support</th>
                    <th className="tabular">TP</th>
                    <th className="tabular">FP</th>
                    <th className="tabular">FN</th>
                    <th className="tabular">Precision</th>
                    <th className="tabular">Recall</th>
                    <th className="tabular">F1</th>
                  </tr>
                </thead>
                <tbody>
                  {evalReport.perClass.map(row => (
                    <tr key={row.department}>
                      <td style={{ fontWeight: 600 }}>{deptLabel(row.department as Department, uiLang)}</td>
                      <td className="tabular">{row.support}</td>
                      <td className="tabular">{row.tp}</td>
                      <td className="tabular">{row.fp}</td>
                      <td className="tabular">{row.fn}</td>
                      <td className="tabular">{formatPct(row.precision)}</td>
                      <td className="tabular">{formatPct(row.recall)}</td>
                      <td className="tabular" style={{ fontWeight: 600 }}>{formatPct(row.f1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row" style={{ gap: 16, fontSize: 13 }}>
              {evalReport.languages.map(s => (
                <span key={s.language}>
                  <strong>{s.language.toUpperCase()}:</strong> {s.correct}/{s.samples} ({formatPct(s.correct / s.samples)})
                </span>
              ))}
            </div>

            {evalReport.errors.length > 0 && (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <strong>Misclassified / abstained IDs ({evalReport.errors.length}):</strong>{' '}
                {evalReport.errors.map(e => `${e.id} (expected ${e.expected}, got ${e.predicted})`).join(' · ')}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
