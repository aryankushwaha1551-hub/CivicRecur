import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { Analysis, AnalyzedComplaint } from '../../domain/contracts.ts';
import { evidencePacket, validateCandidate, type Candidate } from '../../domain/hypotheses.ts';
import { Badge } from '../components/Primitives.tsx';

type Phase = 'idle' | 'generating' | 'success' | 'error';
type ReviewDecision = 'pending' | 'approved' | 'disputed';

export function LiveAnalysis({
  analysis,
  clusterId,
  disabledReason,
  complaintsById,
  onOpenComplaint,
}: {
  analysis: Analysis;
  clusterId: string;
  disabledReason?: string | null;
  complaintsById?: Map<string, AnalyzedComplaint>;
  onOpenComplaint?: (c: AnalyzedComplaint) => void;
}) {
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [reviewDecision, setReviewDecision] = useState<ReviewDecision>('pending');

  const packet = disabledReason ? null : evidencePacket(analysis, clusterId);
  const isDisabled = Boolean(disabledReason) || !packet;
  const isGenerating = phase === 'generating';

  async function generate() {
    if (isDisabled || !packet) return;
    setPhase('generating');
    setCandidate(null);
    setReviewDecision('pending');
    setStatus('Requesting live Gemini analysis from bounded synthetic evidence…');
    try {
      const response = await fetch('/api/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ datasetVersion: analysis.datasetVersion, clusterId }),
        signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      if (result.mode !== 'pending-human') {
        setPhase('error');
        setStatus(`Live AI unavailable (${String(result.reason ?? result.error ?? response.status)}). Deterministic rule-based findings remain available below.`);
      } else if (await validateCandidate(result.candidate, packet)) {
        setCandidate(result.candidate);
        setPhase('success');
        setStatus('Live Gemini hypothesis validated against cited evidence. Pending officer review.');
      } else {
        setPhase('error');
        setStatus('Evidence validation failed for the model response. Use the deterministic rule-based finding below.');
      }
    } catch {
      setPhase('error');
      setStatus('Live AI request failed or timed out. Deterministic rule-based findings remain available below.');
    }
  }

  const citedEvidence = candidate && packet
    ? packet.evidence.filter(e => candidate.interpretation.complaintIds.includes(e.complaintId))
    : [];

  return (
    <section
      className="card stack"
      aria-label="Live Gemini hypothesis generator"
      aria-busy={isGenerating}
      style={{ gap: 16 }}
    >
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="stack" style={{ gap: 4, flex: '1 1 320px' }}>
          <div className="row" style={{ gap: 8 }}>
            <Bot size={18} strokeWidth={1.5} />
            <h2 className="card-title">AI Assistant (Gemini)</h2>
            {isDisabled ? (
              <Badge tone="neutral">Disabled for selection</Badge>
            ) : phase === 'generating' ? (
              <Badge tone="watch">Checking…</Badge>
            ) : phase === 'success' ? (
              <Badge tone="accent">AI Suggestion (Needs Review)</Badge>
            ) : phase === 'error' ? (
              <Badge tone="priority">Using Rule-Based Fallback</Badge>
            ) : (
              <Badge tone="neutral">Optional AI Check</Badge>
            )}
          </div>
          <p className="card-desc">
            {disabledReason
              ? disabledReason
              : 'Sends only redacted complaint excerpts to Gemini to suggest possible causes. An officer must verify any AI suggestion before acting.'}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={generate}
          disabled={isDisabled || isGenerating}
        >
          {isGenerating ? (
            <>
              <Loader2 size={16} strokeWidth={1.5} className="spin" />
              Finding Possible Causes…
            </>
          ) : (
            <>
              <Sparkles size={16} strokeWidth={1.5} />
              {candidate ? 'Run AI Check Again' : 'Find Possible Causes with AI'}
            </>
          )}
        </button>
      </div>

      {status && (
        <div
          role="status"
          aria-live="polite"
          className={
            phase === 'error'
              ? 'callout callout-warn'
              : phase === 'success'
                ? 'callout callout-accent'
                : 'callout'
          }
        >
          {phase === 'error' ? (
            <AlertCircle size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : phase === 'success' ? (
            <CheckCircle2 size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
          ) : (
            <Loader2 size={16} strokeWidth={1.5} className={isGenerating ? 'spin' : undefined} style={{ flexShrink: 0, marginTop: 2 }} />
          )}
          <div style={{ flex: 1 }}>
            <strong>{status}</strong>
            {reviewDecision !== 'pending' && (
              <span style={{ marginLeft: 8, fontSize: 12.5 }}>
                ({reviewDecision === 'approved' ? 'Approved for field verification in this session' : 'Disputed in this session'})
              </span>
            )}
          </div>
        </div>
      )}

      {candidate && (
        <motion.div
          className="stack"
          style={{ gap: 16 }}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <div
            className="row"
            style={{
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-md)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <div className="row" style={{ gap: 12 }}>
              <span><strong>Model:</strong> <span className="mono">{candidate.model}</span></span>
              <span><strong>Prompt:</strong> <span className="mono">{candidate.promptVersion}</span></span>
              <span><strong>Generated:</strong> <span className="tabular">{candidate.generatedAt}</span></span>
              <span><strong>Digest:</strong> <span className="mono">{candidate.evidenceDigest.slice(0, 12)}…</span></span>
            </div>
            <Badge
              tone={
                reviewDecision === 'approved'
                  ? 'accent'
                  : reviewDecision === 'disputed'
                    ? 'priority'
                    : 'watch'
              }
            >
              {reviewDecision === 'approved'
                ? 'Approved in session'
                : reviewDecision === 'disputed'
                  ? 'Disputed in session'
                  : 'Pending officer review'}
            </Badge>
          </div>

          <div className="grid-2">
            <div className="stack" style={{ gap: 12 }}>
              <div className="stack" style={{ gap: 4 }}>
                <span className="kpi-label">Possible Cause (AI Suggestion — Not Confirmed)</span>
                <p>{candidate.interpretation.hypothesis}</p>
              </div>
              <div className="stack" style={{ gap: 4 }}>
                <span className="kpi-label">Another Possible Cause</span>
                <p style={{ color: 'var(--text-secondary)' }}>{candidate.interpretation.alternative}</p>
              </div>
            </div>

            <div className="stack" style={{ gap: 12 }}>
              <div className="callout callout-warn">
                <HelpCircle size={16} strokeWidth={1.5} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>What We Don't Know Yet:</strong> {candidate.interpretation.uncertainty}
                </div>
              </div>
              <div
                className="stack"
                style={{
                  gap: 4,
                  padding: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <span className="kpi-label">How to Check on the Ground</span>
                <p style={{ fontSize: 13.5 }}>{candidate.interpretation.verification}</p>
              </div>
            </div>
          </div>

          <div className="stack" style={{ gap: 8 }}>
            <span className="kpi-label">Supporting Complaints Cited by AI ({citedEvidence.length})</span>
            {citedEvidence.map(ev => {
              const full = complaintsById?.get(ev.complaintId);
              return (
                <div key={ev.complaintId} className="evidence-item">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="mono" style={{ fontWeight: 600 }}>{ev.complaintId}</span>
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{ev.reportedOn}</span>
                    </div>
                    {full && onOpenComplaint && (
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

          <div
            className="row"
            style={{
              justifyContent: 'space-between',
              paddingTop: 12,
              borderTop: '1px solid var(--border-light)',
            }}
          >
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Human review required: verify cited excerpts support the mechanism before acting.
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${reviewDecision === 'approved' ? 'btn-primary' : ''}`}
                aria-pressed={reviewDecision === 'approved'}
                onClick={() => {
                  setReviewDecision('approved');
                  setStatus('Approved for field verification in this session');
                }}
              >
                <ShieldCheck size={14} strokeWidth={1.5} />
                Accept for Field Check
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-pressed={reviewDecision === 'disputed'}
                onClick={() => {
                  setReviewDecision('disputed');
                  setStatus('Disputed in this session');
                }}
              >
                <XCircle size={14} strokeWidth={1.5} />
                Disagree
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </section>
  );
}
