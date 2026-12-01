import { useState } from 'react';
import { motion } from 'motion/react';
import { X, Table2, BarChart3 } from 'lucide-react';
import type { AnalyzedComplaint, Department, IssueCluster } from '../../foundation.ts';
import { issues } from '../../foundation.ts';
import { classificationReasonLabel, closureNoteLabel, deptLabel, statusLabel, type UiLang } from '../labels.ts';

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'accent' | 'priority' | 'watch' | 'neutral';
  children: React.ReactNode;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function urgencyTone(level: IssueCluster['urgency']['level']): 'priority' | 'watch' | 'accent' {
  if (level === 'priority') return 'priority';
  if (level === 'watch') return 'watch';
  return 'accent';
}

export function MetricCard({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note?: string;
}) {
  return (
    <div className="kpi-card">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      {note && <span className="kpi-note">{note}</span>}
    </div>
  );
}

export function TicketDrawer({
  complaint,
  onClose,
  uiLang,
}: {
  complaint: AnalyzedComplaint | null;
  onClose: () => void;
  uiLang: UiLang;
}) {
  if (!complaint) return null;
  const symptomDef = complaint.classification.symptom ? issues[complaint.classification.symptom] : null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Complaint ${complaint.id} details`}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.aside
        className="drawer-panel"
        initial={{ x: 24, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className="kpi-label">Redacted Evidence Record</span>
            <h2 className="card-title mono" style={{ fontSize: 18 }}>{complaint.id}</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close record drawer">
            <X size={16} strokeWidth={1.5} /> Close
          </button>
        </div>

        <div className="row">
          <Badge tone="accent">{complaint.district}</Badge>
          <Badge tone="neutral">{deptLabel(complaint.classification.department, uiLang)}</Badge>
          <Badge tone={complaint.status === 'reopened' ? 'priority' : 'neutral'}>
            {statusLabel(complaint.status)}
          </Badge>
          <Badge tone="neutral">
            {complaint.language.toUpperCase()} ({complaint.languageSource === 'declared' ? 'declared' : 'script est.'})
          </Badge>
        </div>

        <div className="evidence-item">
          <span className="kpi-label">Reported Narrative · {complaint.reportedOn}</span>
          <p lang={complaint.language === 'hi' ? 'hi' : undefined}>{complaint.text}</p>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <h3 className="card-title" style={{ fontSize: 14, marginBottom: 8 }}>Bilingual Rule Classification</h3>
          <div className="stack" style={{ gap: 6, fontSize: 13 }}>
            <div><strong>Symptom:</strong> {symptomDef ? `${symptomDef.label[0]} / ${symptomDef.label[1]}` : 'None assigned'}</div>
            <div><strong>Reason:</strong> {classificationReasonLabel(complaint.classification.reason)}</div>
            <div><strong>Matched concepts:</strong> {complaint.classification.matched.length ? complaint.classification.matched.join(', ') : 'None'}</div>
            {complaint.classification.details.length > 0 && (
              <div><strong>Context details:</strong> {complaint.classification.details.join(', ')}</div>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <h3 className="card-title" style={{ fontSize: 14, marginBottom: 8 }}>Resolution & Reopening Signals</h3>
          <div className="stack" style={{ gap: 6, fontSize: 13 }}>
            <div><strong>Closure note quality:</strong> {closureNoteLabel(complaint.resolution.note)}</div>
            <div><strong>Reopen evidence:</strong> {complaint.resolution.reopenEvidence}</div>
            <div><strong>Days to first closure:</strong> {complaint.resolution.daysToFirstClosure ?? 'N/A'}</div>
            <div><strong>First closed on:</strong> {complaint.firstClosedOn ?? '—'}</div>
            <div><strong>First reopened on:</strong> {complaint.firstReopenedOn ?? '—'}</div>
            <div>
              <strong>Resolution text:</strong>{' '}
              <span lang={complaint.language === 'hi' ? 'hi' : undefined}>
                {complaint.resolutionText || '—'}
              </span>
            </div>
          </div>
        </div>
      </motion.aside>
    </div>
  );
}

export function DepartmentChart({
  complaints,
  clusters,
  uiLang,
}: {
  complaints: AnalyzedComplaint[];
  clusters: IssueCluster[];
  uiLang: UiLang;
}) {
  const [showTable, setShowTable] = useState(false);
  const depts: Department[] = ['water', 'electricity', 'roads', 'sanitation', 'unknown'];

  const rows = depts.map(dept => {
    const total = complaints.filter(c => c.classification.department === dept).length;
    const recurringIds = new Set(
      clusters.filter(c => c.department === dept && c.recurring).flatMap(c => c.memberIds),
    );
    return { dept, label: deptLabel(dept, uiLang), total, recurring: recurringIds.size };
  });

  const maxVal = Math.max(1, ...rows.map(r => r.total));

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{uiLang === 'hi' ? 'विभागवार शिकायत वितरण' : 'Department Distribution'}</h2>
          <p className="card-desc">Total classified tickets vs. recurring cluster members</p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setShowTable(v => !v)}
          aria-pressed={showTable}
        >
          {showTable ? <><BarChart3 size={14} /> Chart view</> : <><Table2 size={14} /> Table equivalent</>}
        </button>
      </div>

      {showTable ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Department</th>
                <th className="tabular">Total Tickets</th>
                <th className="tabular">In Recurring Groups</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.dept}>
                  <td>{r.label}</td>
                  <td className="tabular">{r.total}</td>
                  <td className="tabular">{r.recurring}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="stack" style={{ gap: 14 }}>
          {rows.map(r => (
            <div key={r.dept} className="stack" style={{ gap: 5 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>{r.label}</span>
                <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                  {r.total} total · {r.recurring} recurring
                </span>
              </div>
              <div
                style={{
                  height: 12,
                  background: 'var(--bg-subtle)',
                  borderRadius: 999,
                  overflow: 'hidden',
                  position: 'relative',
                }}
                aria-hidden="true"
              >
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: r.total / maxVal }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    width: '100%',
                    height: '100%',
                    transformOrigin: 'left',
                    background: '#cbd5e1',
                    borderRadius: 999,
                    position: 'absolute',
                    left: 0,
                    top: 0,
                  }}
                />
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: r.recurring / maxVal }}
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    width: '100%',
                    height: '100%',
                    transformOrigin: 'left',
                    background: 'var(--accent)',
                    borderRadius: 999,
                    position: 'absolute',
                    left: 0,
                    top: 0,
                  }}
                />
              </div>
            </div>
          ))}
          <div className="row" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            <span className="row" style={{ gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--accent)', display: 'inline-block' }} />
              Recurring cluster members
            </span>
            <span className="row" style={{ gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: '#cbd5e1', display: 'inline-block' }} />
              All tickets in department
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
