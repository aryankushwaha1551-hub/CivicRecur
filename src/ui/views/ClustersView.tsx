import { useMemo, useState } from 'react';
import { Copy, GitCompare, ShieldAlert } from 'lucide-react';
import type { Analysis, AnalyzedComplaint } from '../../foundation.ts';
import { issues, semanticSimilarity } from '../../foundation.ts';
import { Badge, urgencyTone } from '../components/Primitives.tsx';
import { closureNoteLabel, deptLabel, statusLabel, trendDirectionLabel, type NavTab, type UiLang } from '../labels.ts';

export function ClustersView({
  analysis,
  uiLang,
  selectedClusterId,
  onSelectClusterId,
  onNavigate,
  onOpenComplaint,
}: {
  analysis: Analysis;
  uiLang: UiLang;
  selectedClusterId: string | null;
  onSelectClusterId: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenComplaint: (c: AnalyzedComplaint) => void;
}) {
  const [subTab, setSubTab] = useState<'clusters' | 'duplicates'>('clusters');
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');

  const byId = useMemo(
    () => new Map(analysis.complaints.map(c => [c.id, c])),
    [analysis.complaints],
  );

  const activeCluster = useMemo(
    () => analysis.clusters.find(c => c.id === selectedClusterId) ?? analysis.clusters.find(c => c.recurring) ?? analysis.clusters[0] ?? null,
    [analysis.clusters, selectedClusterId],
  );

  const members = useMemo(
    () => (activeCluster ? activeCluster.memberIds.map(id => byId.get(id)).filter((x): x is AnalyzedComplaint => !!x) : []),
    [activeCluster, byId],
  );

  const leftTicket = byId.get(compareLeftId) ?? members[0] ?? null;
  const rightTicket = byId.get(compareRightId) ?? members[1] ?? members[0] ?? null;
  const simScore = leftTicket && rightTicket ? semanticSimilarity(leftTicket.text, rightTicket.text) : null;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'दोहराई गई समस्याएँ' : 'Repeated Problems'}</h1>
          <p className="page-subtitle">
            Review grouped complaints reported on two or more separate days within 28 days, plus possible duplicate reports.
          </p>
        </div>
        <div className="row" role="tablist" aria-label="Investigation mode">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'clusters'}
            className={`btn btn-sm ${subTab === 'clusters' ? 'btn-primary' : ''}`}
            onClick={() => setSubTab('clusters')}
          >
            Problem Groups ({analysis.clusters.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'duplicates'}
            className={`btn btn-sm ${subTab === 'duplicates' ? 'btn-primary' : ''}`}
            onClick={() => setSubTab('duplicates')}
          >
            <Copy size={13} /> Similar / Duplicate Reports ({analysis.duplicates.exact + analysis.duplicates.near})
          </button>
        </div>
      </header>

      {subTab === 'duplicates' ? (
        <section className="card stack">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <h2 className="card-title">Exact & Bilingual Near-Duplicate Candidates</h2>
              <p className="card-desc">
                {analysis.duplicates.exact} exact · {analysis.duplicates.near} near pairs. Distinct ticket IDs retain volume; same-day copies do not inflate reporting-day alerts.
              </p>
            </div>
          </div>

          {analysis.duplicates.truncated && (
            <div className="callout callout-warn">
              Showing the first 200 duplicate pair examples. Totals above reflect all detected pairs.
            </div>
          )}

          {analysis.duplicates.pairs.length === 0 ? (
            <p className="card-desc">No exact or near-duplicate pairs detected in this dataset.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th className="tabular">Similarity</th>
                    <th>Left Ticket</th>
                    <th>Right Ticket</th>
                    <th>Shared Context</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.duplicates.pairs.map((p, idx) => {
                    const l = byId.get(p.left);
                    const r = byId.get(p.right);
                    return (
                      <tr key={`${p.left}-${p.right}-${idx}`}>
                        <td><Badge tone={p.kind === 'exact' ? 'watch' : 'neutral'}>{p.kind}</Badge></td>
                        <td className="tabular">{p.similarity.toFixed(2)}</td>
                        <td>
                          {l ? (
                            <button type="button" className="btn btn-sm btn-ghost mono" onClick={() => onOpenComplaint(l)}>
                              {l.id} ({l.reportedOn})
                            </button>
                          ) : p.left}
                        </td>
                        <td>
                          {r ? (
                            <button type="button" className="btn btn-sm btn-ghost mono" onClick={() => onOpenComplaint(r)}>
                              {r.id} ({r.reportedOn})
                            </button>
                          ) : p.right}
                        </td>
                        <td style={{ fontSize: 12.5 }}>{p.shared.length ? p.shared.join(', ') : 'Exact normalized text'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <div className="grid-2" style={{ gridTemplateColumns: 'minmax(280px, 360px) 1fr', alignItems: 'start' }}>
          <section className="card stack" aria-label="Cluster list" style={{ padding: 14 }}>
            <h2 className="card-title" style={{ fontSize: 14, padding: '0 4px' }}>Clusters in Window</h2>
            <div className="stack" style={{ gap: 8 }}>
              {analysis.clusters.map(c => {
                const sym = issues[c.symptom];
                const selected = activeCluster?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectClusterId(c.id)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-light)'}`,
                      background: selected ? 'var(--accent-tint)' : 'var(--bg-surface)',
                      cursor: 'pointer',
                    }}
                  >
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                      <strong style={{ fontSize: 13.5 }}>{c.district} · {sym.label[0]}</strong>
                      <Badge tone={urgencyTone(c.urgency.level)}>{c.urgency.level}</Badge>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {deptLabel(c.department, uiLang)} · {c.memberIds.length} tickets · {c.reportingDays} distinct days
                      {c.recurring ? ' · Recurring' : ' · Single-day'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {activeCluster ? (
            <section className="stack" aria-label="Cluster detail">
              <div className="card stack">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <span className="kpi-label">{activeCluster.district} · {deptLabel(activeCluster.department, uiLang)}</span>
                    <h2 className="card-title" style={{ fontSize: 20 }}>
                      {issues[activeCluster.symptom].label[0]} /{' '}
                      <span lang="hi">{issues[activeCluster.symptom].label[1]}</span>
                    </h2>
                  </div>
                  <div className="row">
                    {activeCluster.finding && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('intelligence')}>
                        Find the Real Problem
                      </button>
                    )}
                    {activeCluster.finding && (
                      <button type="button" className="btn btn-sm" onClick={() => onNavigate('prevention')}>
                        Plan Action
                      </button>
                    )}
                  </div>
                </div>

                <div className="row">
                  <Badge tone={urgencyTone(activeCluster.urgency.level)}>
                    Urgency: {activeCluster.urgency.level}
                  </Badge>
                  <Badge tone={activeCluster.recurring ? 'accent' : 'neutral'}>
                    {activeCluster.recurring ? 'Recurring (>= 2 days)' : 'Not recurring'}
                  </Badge>
                  <Badge tone="neutral">
                    Trend: {trendDirectionLabel(activeCluster.trend)} ({activeCluster.trend.recentDays}d vs {activeCluster.trend.previousDays}d)
                  </Badge>
                  <Badge tone={activeCluster.reopenedTickets > 0 ? 'priority' : 'neutral'}>
                    {activeCluster.reopenedTickets} reopened
                  </Badge>
                </div>

                {activeCluster.urgency.reasons.length > 0 && (
                  <div className="callout">
                    <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <strong>Urgency signals:</strong> {activeCluster.urgency.reasons.join(' · ')}
                    </div>
                  </div>
                )}
              </div>

              <div className="card stack">
                <h3 className="card-title">Complaints in This Group ({members.length})</h3>
                <div className="stack" style={{ gap: 10 }}>
                  {members.map(m => (
                    <div key={m.id} className="evidence-item">
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <div className="row" style={{ gap: 8 }}>
                          <span className="mono" style={{ fontWeight: 700 }}>{m.id}</span>
                          <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{m.reportedOn}</span>
                          <Badge tone={m.status === 'reopened' ? 'priority' : 'neutral'}>{statusLabel(m.status)}</Badge>
                          <Badge tone={m.resolution.note === 'generic' || m.resolution.note === 'missing' ? 'watch' : 'neutral'}>
                            {closureNoteLabel(m.resolution.note)}
                          </Badge>
                        </div>
                        <button type="button" className="btn btn-sm" onClick={() => onOpenComplaint(m)}>
                          Inspect Record
                        </button>
                      </div>
                      <p lang={m.language === 'hi' ? 'hi' : undefined}>{m.text}</p>
                      {m.classification.matched.length > 0 && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Matched concepts: {m.classification.matched.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {members.length >= 2 && (
                <div className="card stack">
                  <div className="row" style={{ gap: 8 }}>
                    <GitCompare size={16} />
                    <h3 className="card-title">Compare Two Complaints</h3>
                  </div>
                  <p className="card-desc">
                    Checks how closely two complaints match on issue and context (0 to 1, not a probability).
                  </p>
                  <div className="row">
                    <select
                      aria-label="Left complaint"
                      className="select"
                      value={leftTicket?.id ?? ''}
                      onChange={e => setCompareLeftId(e.target.value)}
                    >
                      {members.map(m => <option key={m.id} value={m.id}>{m.id} ({m.reportedOn})</option>)}
                    </select>
                    <span>vs.</span>
                    <select
                      aria-label="Right complaint"
                      className="select"
                      value={rightTicket?.id ?? ''}
                      onChange={e => setCompareRightId(e.target.value)}
                    >
                      {members.map(m => <option key={m.id} value={m.id}>{m.id} ({m.reportedOn})</option>)}
                    </select>
                    {simScore !== null && (
                      <Badge tone="accent">Cosine similarity: {simScore.toFixed(2)}</Badge>
                    )}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <div className="card">No clusters available to inspect.</div>
          )}
        </div>
      )}
    </div>
  );
}
