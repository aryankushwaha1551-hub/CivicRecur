import { ArrowDownRight, ArrowRight, ArrowUpRight, AlertTriangle, HelpCircle } from 'lucide-react';
import type { Analysis, District, IssueCluster } from '../../foundation.ts';
import { issues } from '../../foundation.ts';
import { Badge, DepartmentChart, MetricCard, urgencyTone } from '../components/Primitives.tsx';
import { deptLabel, formatRatio, trendDirectionLabel, type NavTab, type UiLang } from '../labels.ts';

function TrendPill({ cluster }: { cluster: IssueCluster }) {
  const { trend } = cluster;
  if (!trend.coverageComplete) {
    return (
      <Badge tone="neutral">
        <HelpCircle size={12} /> Insufficient coverage
      </Badge>
    );
  }
  const icon =
    trend.direction === 'increasing' ? <ArrowUpRight size={13} /> :
    trend.direction === 'decreasing' ? <ArrowDownRight size={13} /> :
    <ArrowRight size={13} />;
  return (
    <Badge tone={trend.emerging ? 'priority' : 'neutral'}>
      {icon} {trendDirectionLabel(trend)} ({trend.recentDays}d vs {trend.previousDays}d)
    </Badge>
  );
}

export function OverviewView({
  analysis,
  uiLang,
  onSelectCluster,
  onFilterDistrict,
}: {
  analysis: Analysis;
  uiLang: UiLang;
  onSelectCluster: (clusterId: string, targetTab: NavTab) => void;
  onFilterDistrict: (district: District) => void;
}) {
  const recurringGroups = analysis.clusters.filter(c => c.recurring);
  const urgencyRank = { priority: 0, watch: 1, routine: 2 } as const;
  const sortedClusters = [...analysis.clusters].sort(
    (a, b) => urgencyRank[a.urgency.level] - urgencyRank[b.urgency.level] || b.memberIds.length - a.memberIds.length,
  );
  const maxRecurring = Math.max(1, ...analysis.hotspots.map(h => h.recurringTickets));

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'मुख्य सारांश' : 'CivicRecur Overview'}</h1>
          <p className="page-subtitle">
            28-day window ({analysis.windowStart} to {analysis.asOf}). All counts and alerts are calculated directly from the active complaints.
          </p>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Key derived metrics">
        <MetricCard
          label="Total Complaints"
          value={analysis.complaints.length}
          note={`${analysis.duplicates.exact} exact · ${analysis.duplicates.near} similar pairs`}
        />
        <MetricCard
          label="Repeated Problems"
          value={recurringGroups.length}
          note={`${analysis.alerts.length} rising this week (7d vs prior 7d)`}
        />
        <MetricCard
          label="Repeat Complaints"
          value={formatRatio(analysis.metrics.repeatRate)}
          note={
            analysis.metrics.repeatLookbackComplete
              ? `Full 28-day history · ${analysis.metrics.excludedFromRepeat} excluded`
              : `Partial history · ${analysis.metrics.excludedFromRepeat} excluded`
          }
        />
        <MetricCard
          label="Reopened Complaints"
          value={analysis.metrics.reopenedTickets}
          note={`Vague or missing closure notes: ${formatRatio(analysis.metrics.weakClosureRate)}`}
        />
      </section>

      <div className="grid-2">
        <section className="card" aria-label="District hotspots">
          <div className="card-header">
            <div>
              <h2 className="card-title">{uiLang === 'hi' ? 'सबसे प्रभावित जिले' : 'Most Affected Districts'}</h2>
              <p className="card-desc">Ranked by repeated complaints in the last 28 days</p>
            </div>
          </div>
          {analysis.hotspots.length === 0 ? (
            <p className="card-desc">No recurring district hotspots detected in this window.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>District</th>
                    <th className="tabular">Recurring</th>
                    <th className="tabular">Total</th>
                    <th className="tabular">Groups</th>
                    <th className="tabular">Days</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.hotspots.map(h => {
                    const intensity = h.recurringTickets / maxRecurring;
                    const bg = intensity >= 0.7 ? 'var(--priority-bg)' : intensity >= 0.35 ? 'var(--watch-bg)' : 'var(--accent-tint)';
                    const fg = intensity >= 0.7 ? 'var(--priority)' : intensity >= 0.35 ? 'var(--watch)' : 'var(--accent)';
                    return (
                      <tr
                        key={h.district}
                        className="clickable"
                        onClick={() => onFilterDistrict(h.district)}
                        title={`Explore ${h.district} complaints`}
                      >
                        <td style={{ fontWeight: 600 }}>{h.district}</td>
                        <td className="tabular">
                          <span className="heat-cell" style={{ background: bg, color: fg }}>
                            {h.recurringTickets}
                          </span>
                        </td>
                        <td className="tabular">{h.totalTickets}</td>
                        <td className="tabular">{h.recurringGroups}</td>
                        <td className="tabular">{h.recurringDates}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <DepartmentChart complaints={analysis.complaints} clusters={analysis.clusters} uiLang={uiLang} />
      </div>

      <section className="card" aria-label="Emerging and priority issues">
        <div className="card-header">
          <div>
            <h2 className="card-title">{uiLang === 'hi' ? 'बढ़ती और बार-बार आने वाली समस्याएँ' : 'Rising & Repeated Problems'}</h2>
            <p className="card-desc">
              Last 7 days ({analysis.recentStart}–{analysis.asOf}) compared with prior 7 days ({analysis.previousStart}–{analysis.previousEnd})
            </p>
          </div>
        </div>

        {sortedClusters.length === 0 ? (
          <p className="card-desc">No mapped issue clusters in the active window.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>District & Issue</th>
                  <th>Urgency</th>
                  <th>Weekly Trend (Days)</th>
                  <th className="tabular">Tickets</th>
                  <th className="tabular">Reopened</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedClusters.map(c => {
                  const sym = issues[c.symptom];
                  return (
                    <tr key={c.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{c.district} · {sym.label[0]}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {deptLabel(c.department, uiLang)} · <span lang="hi">{sym.label[1]}</span>
                        </div>
                      </td>
                      <td>
                        <Badge tone={urgencyTone(c.urgency.level)}>
                          {c.urgency.level === 'priority' && <AlertTriangle size={12} />}
                          {c.urgency.level.toUpperCase()}
                        </Badge>
                      </td>
                      <td><TrendPill cluster={c} /></td>
                      <td className="tabular">{c.memberIds.length} ({c.reportingDays}d)</td>
                      <td className="tabular">{c.reopenedTickets}</td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onSelectCluster(c.id, 'clusters')}
                          >
                            View Details
                          </button>
                          {c.finding && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onSelectCluster(c.id, 'intelligence')}
                            >
                              Possible Causes
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-label="Resolution quality by area">
        <div className="card-header">
          <div>
            <h2 className="card-title">{uiLang === 'hi' ? 'शिकायत बंद होने की स्थिति' : 'How Complaints Were Closed'}</h2>
            <p className="card-desc">Vague closure notes and reopened complaints show where an officer should double-check</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>District</th>
                <th>Department</th>
                <th className="tabular">Tickets</th>
                <th className="tabular">Reopened</th>
                <th className="tabular">Weak Closure Rate</th>
                <th className="tabular">Mean Days to Closure</th>
              </tr>
            </thead>
            <tbody>
              {analysis.resolutionByArea.map(area => (
                <tr key={`${area.district}-${area.department}`}>
                  <td style={{ fontWeight: 600 }}>{area.district}</td>
                  <td>{deptLabel(area.department, uiLang)}</td>
                  <td className="tabular">{area.tickets}</td>
                  <td className="tabular">{area.reopenedTickets}</td>
                  <td className="tabular">{formatRatio(area.weakClosureRate)}</td>
                  <td className="tabular">{area.meanDaysToFirstClosure !== null ? `${area.meanDaysToFirstClosure.toFixed(1)}d` : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
