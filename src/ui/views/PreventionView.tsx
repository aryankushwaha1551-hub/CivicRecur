import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Play, Trash2 } from 'lucide-react';
import type {
  Analysis,
  Dataset,
  Decision,
  FeedbackReason,
  Outcome,
  Workflow,
} from '../../foundation.ts';
import {
  advanceIntervention,
  compareAfterIntervention,
  feedbackReasons,
  issues,
  planIntervention,
  recordFeedback,
  workflowMetrics,
} from '../../foundation.ts';
import { Badge, MetricCard } from '../components/Primitives.tsx';
import {
  decisionLabels,
  deptLabel,
  feedbackReasonLabels,
  formatRatio,
  outcomeLabels,
  type UiLang,
} from '../labels.ts';

export function PreventionView({
  dataset,
  analysis,
  workflow,
  persistence,
  uiLang,
  selectedClusterId,
  onSelectClusterId,
  onUpdateWorkflow,
  onClearWorkflow,
}: {
  dataset: Dataset;
  analysis: Analysis;
  workflow: Workflow;
  persistence: 'device' | 'memory' | 'unavailable' | 'invalid-stored-state' | 'conflict';
  uiLang: UiLang;
  selectedClusterId: string | null;
  onSelectClusterId: (id: string) => void;
  onUpdateWorkflow: (next: Workflow) => void;
  onClearWorkflow: () => void;
}) {
  const eligibleClusters = useMemo(
    () => analysis.clusters.filter(c => c.finding !== null),
    [analysis.clusters],
  );

  const activeCluster = useMemo(
    () => eligibleClusters.find(c => c.id === selectedClusterId) ?? eligibleClusters[0] ?? null,
    [eligibleClusters, selectedClusterId],
  );

  const existingFeedback = activeCluster ? workflow.feedback.find(f => f.clusterId === activeCluster.id) : undefined;
  const existingAction = activeCluster ? workflow.actions.find(a => a.clusterId === activeCluster.id) : undefined;

  const [decision, setDecision] = useState<Decision>(existingFeedback?.decision ?? 'accept');
  const [reason, setReason] = useState<FeedbackReason>(existingFeedback?.reason ?? 'consistent-evidence');
  const [dueOn, setDueOn] = useState<string>(existingAction?.dueOn ?? analysis.asOf);
  const [startOn, setStartOn] = useState<string>(analysis.asOf);
  const [completeOn, setCompleteOn] = useState<string>(analysis.asOf);
  const [outcome, setOutcome] = useState<Outcome>('check-completed');
  const [error, setError] = useState<string | null>(null);

  const metrics = useMemo(() => workflowMetrics(workflow), [workflow]);

  const comparison = useMemo(() => {
    if (!activeCluster || existingAction?.status !== 'completed') return null;
    try {
      return compareAfterIntervention(dataset, workflow, activeCluster.id, analysis.asOf);
    } catch {
      return null;
    }
  }, [dataset, workflow, activeCluster, existingAction, analysis.asOf]);

  function handleSaveFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCluster) return;
    setError(null);
    try {
      const next = recordFeedback(workflow, analysis, {
        clusterId: activeCluster.id,
        decision,
        reason,
        on: analysis.asOf,
      });
      onUpdateWorkflow(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save feedback');
    }
  }

  function handlePlanAction(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCluster) return;
    setError(null);
    try {
      const next = planIntervention(workflow, analysis, activeCluster.id, analysis.asOf, dueOn);
      onUpdateWorkflow(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid action schedule');
    }
  }

  function handleStartAction() {
    if (!activeCluster) return;
    setError(null);
    try {
      const next = advanceIntervention(workflow, activeCluster.id, 'in-progress', startOn);
      onUpdateWorkflow(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start action');
    }
  }

  function handleCompleteAction(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCluster) return;
    setError(null);
    try {
      const next = advanceIntervention(workflow, activeCluster.id, 'completed', completeOn, outcome);
      onUpdateWorkflow(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete action');
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicrecur-workflow-${dataset.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{uiLang === 'hi' ? 'आगे की रोकथाम और कार्रवाई' : 'Prevent Future Complaints'}</h1>
          <p className="page-subtitle">
            Confirm whether a finding makes sense and assign a field check. Actions are saved for dataset version <span className="mono">{dataset.version}</span>.
          </p>
        </div>
        <div className="row">
          <Badge tone={persistence === 'device' ? 'accent' : persistence === 'conflict' || persistence === 'unavailable' ? 'priority' : 'neutral'}>
            Storage: {persistence === 'device' ? 'Browser localStorage (demo)' : persistence}
          </Badge>
          <button type="button" className="btn btn-sm" onClick={handleExportJson}>
            <Download size={14} /> Export JSON
          </button>
          <button type="button" className="btn btn-sm" onClick={onClearWorkflow}>
            <Trash2 size={14} /> Clear Device State
          </button>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Workflow metrics">
        <MetricCard
          label="Completed Actions"
          value={formatRatio(metrics.closureRate)}
          note="Completed field checks / total assigned actions"
        />
        <MetricCard
          label="Agreed Findings"
          value={formatRatio(metrics.acceptanceRate)}
          note="Accepted findings / all reviewed findings in this browser"
        />
        <MetricCard
          label="Assigned Actions"
          value={workflow.actions.length}
          note={`${workflow.feedback.length} findings reviewed locally`}
        />
      </section>

      {error && (
        <div className="callout callout-error" role="alert">
          <strong>Validation error:</strong> {error}
        </div>
      )}

      {eligibleClusters.length === 0 ? (
        <div className="card">No recurring clusters with findings are available in the active window.</div>
      ) : (
        <>
          <div className="card row" style={{ justifyContent: 'space-between' }}>
            <div className="field" style={{ minWidth: 280, flex: 1 }}>
              <label className="field-label" htmlFor="prevention-cluster">Select Recurring Finding</label>
              <select
                id="prevention-cluster"
                className="select"
                value={activeCluster?.id ?? ''}
                onChange={e => onSelectClusterId(e.target.value)}
              >
                {eligibleClusters.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.district} · {deptLabel(c.department, uiLang)} · {issues[c.symptom].label[0]}
                  </option>
                ))}
              </select>
            </div>
            {existingFeedback && (
              <Badge tone={existingFeedback.decision === 'accept' ? 'accent' : 'watch'}>
                Latest review: {decisionLabels[existingFeedback.decision]} ({existingFeedback.on})
              </Badge>
            )}
          </div>

          {activeCluster && (
            <div className="grid-2">
              <form className="card stack" onSubmit={handleSaveFeedback}>
                <h2 className="card-title">1. Do You Agree with This Finding?</h2>
                <p className="card-desc">
                  Record whether the evidence supports the recurring finding. This is local reviewer input, separate from human approval of public AI artifacts.
                </p>

                <div className="field">
                  <label className="field-label" htmlFor="fb-decision">Decision</label>
                  <select id="fb-decision" className="select" value={decision} onChange={e => setDecision(e.target.value as Decision)}>
                    <option value="accept">{decisionLabels.accept}</option>
                    <option value="dispute">{decisionLabels.dispute}</option>
                    <option value="insufficient">{decisionLabels.insufficient}</option>
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="fb-reason">Structured Reason</label>
                  <select id="fb-reason" className="select" value={reason} onChange={e => setReason(e.target.value as FeedbackReason)}>
                    {feedbackReasons.map(r => (
                      <option key={r} value={r}>{feedbackReasonLabels[r]}</option>
                    ))}
                  </select>
                </div>

                <button type="submit" className="btn btn-primary">
                  Save Review Decision
                </button>
              </form>

              <div className="card stack">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <h2 className="card-title">2. Assign & Track Field Action</h2>
                  {existingAction && (
                    <Badge tone={existingAction.status === 'completed' ? 'accent' : 'watch'}>
                      {existingAction.status}
                    </Badge>
                  )}
                </div>

                <div style={{ fontSize: 13.5, background: 'var(--bg-canvas)', padding: 12, borderRadius: 'var(--radius-sm)' }}>
                  <div><strong>Team:</strong> {issues[activeCluster.symptom].action.ownerRole}</div>
                  <div><strong>Task:</strong> {issues[activeCluster.symptom].action.task}</div>
                  <div><strong>Measure:</strong> {issues[activeCluster.symptom].action.measure}</div>
                </div>

                {(!existingAction || existingAction.status !== 'completed') && (
                  <form className="row" onSubmit={handlePlanAction} style={{ alignItems: 'flex-end' }}>
                    <div className="field" style={{ flex: 1 }}>
                      <label className="field-label" htmlFor="action-due">Due Date (YYYY-MM-DD)</label>
                      <input id="action-due" type="date" className="input" value={dueOn} onChange={e => setDueOn(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary">
                      {existingAction ? 'Update Due Date' : 'Assign Action'}
                    </button>
                  </form>
                )}

                {existingAction?.status === 'planned' && (
                  <div className="row" style={{ alignItems: 'flex-end', borderTop: '1px solid var(--border-light)', paddingTop: 12 }}>
                    <div className="field" style={{ flex: 1 }}>
                      <label className="field-label" htmlFor="action-start">Start Date</label>
                      <input id="action-start" type="date" className="input" value={startOn} onChange={e => setStartOn(e.target.value)} />
                    </div>
                    <button type="button" className="btn" onClick={handleStartAction}>
                      <Play size={14} /> Mark In Progress
                    </button>
                  </div>
                )}

                {existingAction?.status === 'in-progress' && (
                  <form className="stack" onSubmit={handleCompleteAction} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 12 }}>
                    <div className="row">
                      <div className="field" style={{ flex: 1 }}>
                        <label className="field-label" htmlFor="action-complete">Completion Date</label>
                        <input id="action-complete" type="date" className="input" value={completeOn} onChange={e => setCompleteOn(e.target.value)} />
                      </div>
                      <div className="field" style={{ flex: 1 }}>
                        <label className="field-label" htmlFor="action-outcome">Verification Outcome</label>
                        <select id="action-outcome" className="select" value={outcome} onChange={e => setOutcome(e.target.value as Outcome)}>
                          <option value="check-completed">{outcomeLabels['check-completed']}</option>
                          <option value="issue-persists">{outcomeLabels['issue-persists']}</option>
                          <option value="follow-up-required">{outcomeLabels['follow-up-required']}</option>
                        </select>
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary">
                      <CheckCircle2 size={14} /> Complete with Verification
                    </button>
                  </form>
                )}

                {existingAction?.status === 'completed' && (
                  <div className="callout callout-accent">
                    <div>
                      <strong>Completed on {existingAction.completedOn}:</strong> {existingAction.outcome ? outcomeLabels[existingAction.outcome] : ''}
                      <div style={{ fontSize: 12.5, marginTop: 4 }}>
                        {comparison
                          ? `Observational 7d before (${comparison.before.tickets} tickets / ${comparison.before.reportingDays}d) vs. 7d after (${comparison.after.tickets} tickets / ${comparison.after.reportingDays}d). Causal impact requires field follow-up.`
                          : 'Before/after 7-day comparison unavailable (requires 7 covered days after completion).'}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
