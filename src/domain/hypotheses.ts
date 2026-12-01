import { isObject } from './contracts.ts';
import type { Analysis, Evidence } from './contracts.ts';

export const MODEL_ID = 'gemini-3.1-flash-lite';
export const PROMPT_VERSION = 'hypothesis-1';
export interface EvidencePacket {
  datasetVersion: string; analysisVersion: string; clusterId: string; asOf: string; evidence: Evidence[];
}
export interface Interpretation {
  hypothesis: string; alternative: string; uncertainty: string; verification: string; complaintIds: string[];
}
export interface Candidate {
  source: 'gemini'; reviewStatus: 'pending-human'; model: typeof MODEL_ID; promptVersion: typeof PROMPT_VERSION;
  generatedAt: string; datasetVersion: string; clusterId: string; evidenceDigest: string; interpretation: Interpretation;
}
export interface ApprovedArtifact {
  candidate: Candidate; decision: 'approved'; reviewerType: 'human'; reviewedAt: string;
}
export function evidencePacket(analysis: Analysis, clusterId: string): EvidencePacket | null {
  const cluster = analysis.clusters.find(c => c.id === clusterId);
  if (!cluster?.finding) return null;
  return {
    datasetVersion: analysis.datasetVersion, analysisVersion: analysis.analysisVersion, clusterId, asOf: analysis.asOf,
    evidence: cluster.finding.evidence.map(e => ({ complaintId: e.complaintId, reportedOn: e.reportedOn, excerpt: e.excerpt }))
  };
}
export async function packetDigest(packet: EvidencePacket): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(packet)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
export const proseFields = ['hypothesis', 'alternative', 'uncertainty', 'verification'] as const;
export function validateInterpretation(value: unknown, packet: EvidencePacket): value is Interpretation {
  if (!isObject(value) || Object.keys(value).length !== 5 || !Object.hasOwn(value, 'complaintIds')) return false;
  for (const field of proseFields) {
    const s = value[field];
    // Counts, identifiers, dates and quotations come exclusively from the source packet.
    if (typeof s !== 'string' || s.trim().length < 12 || s.length > 360 ||
        /[\p{Nd}<>"“”\u0000-\u001f]|https?:\/\/|\b(?:punish|penalize|discipline the|guilty|fire the|definitely caused|proven cause)\b/iu.test(s)) return false;
  }
  const ids = value.complaintIds;
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > 6 || new Set(ids).size !== ids.length ||
      !ids.every(id => typeof id === 'string' && packet.evidence.some(e => e.complaintId === id))) return false;
  const dates = new Set(packet.evidence.filter(e => ids.includes(e.complaintId)).map(e => e.reportedOn));
  return dates.size >= 2 && value.alternative !== value.hypothesis;
}
export function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}
export async function validateCandidate(candidate: unknown, packet: EvidencePacket): Promise<boolean> {
  return isObject(candidate) && candidate.source === 'gemini' && candidate.reviewStatus === 'pending-human' &&
    candidate.model === MODEL_ID && candidate.promptVersion === PROMPT_VERSION && isTimestamp(candidate.generatedAt) &&
    candidate.datasetVersion === packet.datasetVersion && candidate.clusterId === packet.clusterId &&
    candidate.evidenceDigest === await packetDigest(packet) && validateInterpretation(candidate.interpretation, packet);
}
