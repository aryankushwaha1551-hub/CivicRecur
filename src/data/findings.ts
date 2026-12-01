import bundled from '../../data/reviewed/hypotheses.json' with { type: 'json' };
import type { Analysis, Dataset, Finding } from '../domain/contracts.ts';
import { isObject } from '../domain/contracts.ts';
import { evidencePacket, isTimestamp, validateCandidate } from '../domain/hypotheses.ts';
import type { ApprovedArtifact } from '../domain/hypotheses.ts';

export function resolveFinding(dataset: Dataset, analysis: Analysis, clusterId: string): Promise<Finding | null> {
  return selectReviewedFinding(dataset, analysis, clusterId, bundled);
}

export async function selectReviewedFinding(dataset: Dataset, analysis: Analysis, clusterId: string, artifacts: readonly unknown[]): Promise<Finding | null> {
  if (dataset.version !== analysis.datasetVersion) throw new Error('Dataset version mismatch');
  const local = analysis.clusters.find(c => c.id === clusterId)?.finding ?? null;
  if (!local || dataset.origin !== 'synthetic-demo' || !artifacts.length) return local;
  const packet = evidencePacket(analysis, clusterId)!;
  for (const entry of artifacts) {
    if (!isObject(entry) || entry.decision !== 'approved' || entry.reviewerType !== 'human' ||
        !isTimestamp(entry.reviewedAt) || !isObject(entry.candidate) ||
        !isTimestamp(entry.candidate.generatedAt) || entry.reviewedAt < entry.candidate.generatedAt) continue;
    if (!globalThis.crypto?.subtle || !await validateCandidate(entry.candidate, packet)) continue;
    const approved = entry as unknown as ApprovedArtifact;
    const { hypothesis, alternative, uncertainty, verification, complaintIds } = approved.candidate.interpretation;
    return {
      ...local, hypothesis, alternative, uncertainty, verification, source: 'human-reviewed-gemini',
      provenance: {
        model: approved.candidate.model, promptVersion: approved.candidate.promptVersion,
        generatedAt: approved.candidate.generatedAt, reviewedAt: approved.reviewedAt,
        reviewerType: 'human', evidenceDigest: approved.candidate.evidenceDigest
      },
      evidence: packet.evidence.filter(e => complaintIds.includes(e.complaintId))
    };
  }
  return local;
}
