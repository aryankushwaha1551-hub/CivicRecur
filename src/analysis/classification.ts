import type { Classification, Department, KnownDepartment, Symptom } from '../domain/contracts.ts';
import { normalize } from '../domain/text.ts';
import { departmentTerms, detailTerms, issues } from './taxonomy.ts';

const phrases = (terms: string[]) => terms.map(term => ' ' + normalize(term) + ' ');
const definitions = (Object.entries(issues) as [Symptom, typeof issues[Symptom]][]).map(([symptom, issue]) => ({
  symptom, department: issue.department, phrases: phrases(issue.phrases), denials: phrases(issue.denials)
}));
const contexts = Object.entries(detailTerms).map(([name, terms]) => ({ name, terms: phrases(terms) }));
const services = (Object.entries(departmentTerms) as [KnownDepartment, string[]][]).map(([id, terms]) => ({
  id, terms: phrases(terms)
}));

export function classify(text: string, hint: Department | null = null): Classification {
  const clauses = text.replace(/\[redacted\]/giu, ' ').split(/[.!?;।\n]|\bbut\b|लेकिन|मगर/iu)
    .map(clause => ' ' + normalize(clause) + ' ');
  const joined = clauses.join(' ');
  const details = contexts.filter(context => context.terms.some(term => joined.includes(term))).map(x => x.name);
  const hits = definitions.flatMap(def => {
    const found = def.phrases.filter(phrase => clauses.some(clause =>
      clause.includes(phrase) && !def.denials.some(denial => clause.includes(denial))));
    return found.length ? [{ ...def, found: found.map(term => term.trim()) }] : [];
  });
  const matched = [...new Set(hits.flatMap(hit => hit.found))];
  const departments = new Set<Department>(hits.map(hit => hit.department));
  if (!departments.size) {
    for (const service of services) {
      if (service.terms.some(term => joined.includes(term))) departments.add(service.id);
    }
  }
  const detected = [...departments][0];
  if (departments.size > 1) return { department: 'unknown', symptom: null, details, matched, reason: 'ambiguous' };
  if (hint && detected && detected !== hint) {
    return { department: 'unknown', symptom: null, details, matched, reason: 'hint-conflict' };
  }
  const department = detected ?? hint ?? 'unknown';
  const symptom = hits.length === 1 ? hits[0]!.symptom : null;
  const reason = symptom ? 'symptom-match' : hits.length > 1 ? 'ambiguous'
    : department === 'unknown' ? 'unrecognized' : 'department-only';
  return { department, symptom, matched, details, reason };
}

// Sparse bilingual concept vectors. A shared symptom carries more weight than
// a shared department. Context (e.g. morning/सुबह) distinguishes near copies.
export interface SemanticVector { weights: Map<string, number>; norm: number }
export function conceptVector(result: Classification): SemanticVector {
  const weights = new Map<string, number>();
  if (result.department !== 'unknown') weights.set(result.department, 1);
  if (result.symptom) weights.set(result.symptom, 3);
  for (const detail of result.details) weights.set(detail, 2);
  return { weights, norm: Math.sqrt([...weights.values()].reduce((sum, n) => sum + n * n, 0)) };
}
export function cosine(a: SemanticVector, b: SemanticVector): number {
  if (!a.norm || !b.norm) return 0;
  let dot = 0;
  for (const [key, weight] of a.weights) dot += weight * (b.weights.get(key) ?? 0);
  return Math.min(1, dot / (a.norm * b.norm));
}
export function semanticSimilarity(left: string, right: string): number {
  return cosine(conceptVector(classify(left)), conceptVector(classify(right)));
}
