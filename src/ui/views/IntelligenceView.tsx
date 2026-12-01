import { useEffect, useMemo, useState } from 'react';
import { Bot, Cpu, FileCheck2, HelpCircle, ShieldCheck } from 'lucide-react';
import type { Analysis, AnalyzedComplaint, Dataset, Finding } from '../../foundation.ts';
import { issues, resolveFinding } from '../../foundation.ts';
import { Badge } from '../components/Primitives.tsx';
import { LiveAnalysis } from './LiveAnalysis.tsx';
import { deptLabel, type NavTab, type UiLang } from '../labels.ts';

export function IntelligenceView({
  dataset,
  analysis,
  uiLang,
  selectedClusterId,
  onSelectClusterId,
  onNavigate,
  onOpenComplaint,
}: {
  dataset: Dataset;
  analysis: Analysis;
  uiLang: UiLang;
  selectedClusterId: string | null;
  onSelectClusterId: (id: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenComplaint: (c: AnalyzedComplaint) => void;
}) {
  const activeCluster = useMemo(
    () => analysis.clusters.find(c => c.id === selectedClusterId) ?? analysis.clusters.find(c => c.recurring) ?? analysis.clusters[0] ?? null,
    [analysis.clusters, selectedClusterId],
  );

  const [finding, setFinding] = useState<Finding | null>(null);
  const [loading, setLoading] = useState(false);

  const byId = useMemo(
    () => new Map(analysis.complaints.map(c => [c.id, c])),
    [analysis.complaints],
  );

  useEffect(() => {
    let cancelled = false;
    if (!activeCluster) {
      setFinding(null);
      return;
    }
    setLoading(true);
    void resolveFinding(dataset, analysis, activeCluster.id).then(res => {
      if (!cancelled) {
        setFinding(res);
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [dataset, analysis, activeCluster]);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'असली समस्या समझें' : 'Find the Real Problem'}</h1>
          <p className="page-subtitle">
            Every suggested cause is tied to real dated complaints. Rule-based suggestions work offline without AI; AI suggestions are clearly labeled and unconfirmed until checked.
          </p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="intel-cluster-select">Select a Problem</label>
          <select
            id="intel-cluster-select"
            className="select"
            value={activeCluster?.id ?? ''}
            onChange={e => onSelectClusterId(e.target.value)}
          >
            {analysis.clusters.map(c => (
              <option key={c.id} value={c.id}>
                {c.district} · {issues[c.symptom].label[0]} ({c.memberIds.length} tickets{c.recurring ? ', recurring' : ''})
              </option>
            ))}
          </select>
        </div>
      </header>

      <LiveAnalysis
        key={dataset.version + (activeCluster?.id ?? 'none')}
        analysis={analysis}
        clusterId={activeCluster?.id ?? ''}
        complaintsById={byId}
        onOpenComplaint={onOpenComplaint}
        disabledReason={
          dataset.origin !== 'synthetic-demo'
            ? 'Live Gemini analysis is disabled on local imports to keep uploaded records off the network.'
            : !activeCluster?.recurring
              ? 'Select a recurring cluster (>= 2 distinct reporting dates) to run live Gemini analysis.'
              : analysis.asOf !== dataset.coverage?.through
                ? `Live Gemini analysis is enabled only on the latest declared snapshot (${dataset.coverage?.through ?? 'N/A'}).`
                : null
        }
      />
      {loading ? (
        <div className="card" role="status">Resolving evidence packet and provenance…</div>
      ) : !activeCluster || !finding ? (
        <div className="card stack">
          <div className="row" style={{ gap: 8 }}>
            <HelpCircle size={18} />
            <h2 className="card-title">Insufficient Recurring Evidence</h2>
          </div>
          <p className="card-desc">
            A cluster requires at least two distinct tickets on separate reporting dates within the 28-day window before a root-cause hypothesis or field check is proposed.
          </p>
        </div>
      ) : (
        <>
          <div className={finding.source === 'human-reviewed-gemini' ? 'callout callout-accent' : 'callout'}>
            {finding.source === 'human-reviewed-gemini' ? <Bot size={18} /> : <Cpu size={18} />}
            <div style={{ flex: 1 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                <strong>
                  {finding.source === 'human-reviewed-gemini'
                    ? 'Human-Reviewed AI Suggestion (Gemini)'
                    : 'Rule-Based Suggestion (Automatic, No AI)'}
                </strong>
                <Badge tone={finding.source === 'human-reviewed-gemini' ? 'accent' : 'neutral'}>
                  {finding.source === 'human-reviewed-gemini' ? 'Human-Reviewed AI' : 'Automatic Rule Check'}
                </Badge>
              </div>
              {finding.provenance ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Model: <span className="mono">{finding.provenance.model}</span> · Prompt: <span className="mono">{finding.provenance.promptVersion}</span> · Reviewed by {finding.provenance.reviewerType} on {finding.provenance.reviewedAt} · Digest: <span className="mono">{finding.provenance.evidenceDigest.slice(0, 12)}…</span>
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Generated automatically from bilingual rules on your device without an API key. No human-reviewed AI artifact is bundled for this problem yet.
                </div>
              )}
            </div>
          </div>

          <div className="grid-2">
            <section className="card stack">
              <div>
                <span className="kpi-label">Observation · {activeCluster.district} · {deptLabel(activeCluster.department, uiLang)}</span>
                <h2 className="card-title" style={{ marginTop: 4 }}>{finding.observation}</h2>
              </div>

              <div className="stack" style={{ gap: 6 }}>
                <span className="kpi-label">Possible Cause (Not Yet Confirmed)</span>
                <p>{finding.hypothesis}</p>
              </div>

              <div className="stack" style={{ gap: 6 }}>
                <span className="kpi-label">Another Possible Cause</span>
                <p style={{ color: 'var(--text-secondary)' }}>{finding.alternative}</p>
              </div>

              <div className="callout callout-warn">
                <HelpCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>What We Don't Know Yet:</strong> {finding.uncertainty}
                </div>
              </div>
            </section>

            <section className="card stack">
              <div className="row" style={{ gap: 8 }}>
                <ShieldCheck size={18} color="var(--accent)" />
                <h2 className="card-title">Suggested Action & Field Check</h2>
              </div>
              <p>{finding.verification}</p>
              <div className="card" style={{ background: 'var(--bg-canvas)', padding: 14 }}>
                <div className="stack" style={{ gap: 6, fontSize: 13.5 }}>
                  <div><strong>Responsible team:</strong> {finding.intervention.ownerRole}</div>
                  <div><strong>Suggested action:</strong> {finding.intervention.task}</div>
                  <div><strong>How to verify:</strong> {finding.intervention.measure}</div>
                </div>
              </div>
              <div className="row" style={{ marginTop: 'auto' }}>
                <button type="button" className="btn btn-primary" onClick={() => onNavigate('prevention')}>
                  <FileCheck2 size={15} /> Plan Prevention Action
                </button>
                <button type="button" className="btn" onClick={() => onNavigate('clusters')}>
                  View All Complaints in Group
                </button>
              </div>
            </section>
          </div>

          <section className="card stack">
            <h2 className="card-title">Supporting Complaints ({finding.evidence.length})</h2>
            <p className="card-desc">Click any evidence ID to open the full redacted complaint and resolution history.</p>
            <div className="stack" style={{ gap: 10 }}>
              {finding.evidence.map(ev => {
                const full = byId.get(ev.complaintId);
                return (
                  <div key={ev.complaintId} className="evidence-item">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div className="row" style={{ gap: 8 }}>
                        <span className="mono" style={{ fontWeight: 700 }}>{ev.complaintId}</span>
                        <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ev.reportedOn}</span>
                      </div>
                      {full && (
                        <button type="button" className="btn btn-sm" onClick={() => onOpenComplaint(full)}>
                          Open Full Record
                        </button>
                      )}
                    </div>
                    <p lang={full?.language === 'hi' ? 'hi' : undefined}>{ev.excerpt}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
