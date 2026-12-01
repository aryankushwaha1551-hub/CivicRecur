import { useMemo, useState } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import type { Analysis, AnalyzedComplaint, Department, District, Language, Status } from '../../foundation.ts';
import { DEPARTMENTS, issues, summarizeResolutions } from '../../foundation.ts';
import { Badge } from '../components/Primitives.tsx';
import { closureNoteLabel, deptLabel, formatRatio, statusLabel, type UiLang } from '../labels.ts';

export function ExplorerView({
  analysis,
  uiLang,
  initialDistrict,
  onOpenComplaint,
}: {
  analysis: Analysis;
  uiLang: UiLang;
  initialDistrict: District | 'all';
  onOpenComplaint: (c: AnalyzedComplaint) => void;
}) {
  const [query, setQuery] = useState('');
  const [district, setDistrict] = useState<District | 'all'>(initialDistrict);
  const [department, setDepartment] = useState<Department | 'all'>('all');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [language, setLanguage] = useState<Language | 'all'>('all');
  const [recurringOnly, setRecurringOnly] = useState(false);

  const recurringIds = useMemo(
    () => new Set(analysis.clusters.filter(c => c.recurring).flatMap(c => c.memberIds)),
    [analysis.clusters],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return analysis.complaints.filter(c => {
      if (district !== 'all' && c.district !== district) return false;
      if (department !== 'all' && c.classification.department !== department) return false;
      if (status !== 'all' && c.status !== status) return false;
      if (language !== 'all' && c.language !== language) return false;
      if (recurringOnly && !recurringIds.has(c.id)) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q) ||
        c.resolutionText.toLowerCase().includes(q) ||
        c.classification.matched.some(m => m.toLowerCase().includes(q))
      );
    });
  }, [analysis.complaints, district, department, status, language, recurringOnly, recurringIds, query]);

  const summary = useMemo(() => summarizeResolutions(filtered), [filtered]);

  function resetFilters() {
    setQuery('');
    setDistrict('all');
    setDepartment('all');
    setStatus('all');
    setLanguage('all');
    setRecurringOnly(false);
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'शिकायतें देखें' : 'View Complaints'}</h1>
          <p className="page-subtitle">
            Search and filter redacted complaints. Click any row to read the full record and closure history.
          </p>
        </div>
      </header>

      <section className="card stack" aria-label="Search and filters">
        <div className="row" style={{ gap: 12 }}>
          <div className="field" style={{ flex: '1 1 240px' }}>
            <label className="field-label" htmlFor="explorer-search">Search complaints, ID, or keywords</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }} />
              <input
                id="explorer-search"
                type="search"
                className="input"
                style={{ width: '100%', paddingLeft: 32 }}
                placeholder="e.g. दबाव, pressure, Bhopal, T-104…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="filter-district">District</label>
            <select id="filter-district" className="select" value={district} onChange={e => setDistrict(e.target.value as District | 'all')}>
              <option value="all">All districts</option>
              <option value="Bhopal">Bhopal</option>
              <option value="Indore">Indore</option>
              <option value="Sehore">Sehore</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="filter-dept">Department</label>
            <select id="filter-dept" className="select" value={department} onChange={e => setDepartment(e.target.value as Department | 'all')}>
              <option value="all">All departments</option>
              {DEPARTMENTS.map(d => <option key={d} value={d}>{deptLabel(d, uiLang)}</option>)}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="filter-status">Status</label>
            <select id="filter-status" className="select" value={status} onChange={e => setStatus(e.target.value as Status | 'all')}>
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="reopened">Reopened</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="filter-lang">Language</label>
            <select id="filter-lang" className="select" value={language} onChange={e => setLanguage(e.target.value as Language | 'all')}>
              <option value="all">All languages</option>
              <option value="hi">Hindi (hi)</option>
              <option value="en">English (en)</option>
              <option value="mixed">Mixed</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <label className="row" style={{ gap: 7, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={recurringOnly}
              onChange={e => setRecurringOnly(e.target.checked)}
            />
            Repeated problems only
          </label>
          <button type="button" className="btn btn-sm btn-ghost" onClick={resetFilters}>
            <RotateCcw size={13} /> Reset filters
          </button>
        </div>
      </section>

      <div className="callout" aria-live="polite">
        <div className="row" style={{ gap: 18, fontSize: 13 }}>
          <span><strong>{filtered.length}</strong> of {analysis.complaints.length} tickets shown</span>
          <span>Reopened: <strong>{summary.reopenedTickets}</strong></span>
          <span>Weak closure: <strong>{formatRatio(summary.weakClosureRate)}</strong></span>
          <span>Mean closure: <strong>{summary.meanDaysToFirstClosure !== null ? `${summary.meanDaysToFirstClosure.toFixed(1)}d` : 'N/A'}</strong></span>
        </div>
      </div>

      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
            No complaints match the selected filters.
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>ID & Date</th>
                  <th>District & Dept</th>
                  <th>Redacted Narrative</th>
                  <th>Problem / Status</th>
                  <th>Closure Note</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(c => {
                  const sym = c.classification.symptom ? issues[c.classification.symptom] : null;
                  return (
                    <tr
                      key={c.id}
                      className="clickable"
                      onClick={() => onOpenComplaint(c)}
                    >
                      <td>
                        <div className="mono" style={{ fontWeight: 600 }}>{c.id}</div>
                        <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.reportedOn}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{c.district}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{deptLabel(c.classification.department, uiLang)}</div>
                      </td>
                      <td style={{ maxWidth: 420 }}>
                        <p lang={c.language === 'hi' ? 'hi' : undefined} style={{ fontSize: 13.5 }}>
                          {c.text}
                        </p>
                      </td>
                      <td>
                        <div className="stack" style={{ gap: 5 }}>
                          <Badge tone={recurringIds.has(c.id) ? 'accent' : 'neutral'}>
                            {sym ? sym.label[0] : c.classification.reason}
                          </Badge>
                          <Badge tone={c.status === 'reopened' ? 'priority' : 'neutral'}>
                            {statusLabel(c.status)}
                          </Badge>
                        </div>
                      </td>
                      <td>
                        <Badge tone={c.resolution.note === 'generic' || c.resolution.note === 'missing' ? 'watch' : 'neutral'}>
                          {closureNoteLabel(c.resolution.note)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
