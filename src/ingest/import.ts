import Papa from 'papaparse';
import { isObject } from '../domain/contracts.ts';
import type { Complaint, Coverage, Dataset, Language, Status } from '../domain/contracts.ts';
import { isCivilDate, validateCoverage } from '../domain/dates.ts';
import { departmentHint, districtOf, estimateLanguage, normalize } from '../domain/text.ts';
import { meaningfulText, redactText } from './privacy.ts';

export const IMPORT_LIMITS = { bytes: 1_048_576, rows: 500, narrative: 1000 } as const;
export type FileFormat = 'csv' | 'json';
const required = ['ticket_id', 'reported_on', 'district', 'text'] as const;
const optional = ['service', 'language', 'status', 'first_closed_on', 'first_reopened_on', 'resolution_text'] as const;
const fields = [...required, ...optional];
export interface RowProblem { row: number; field: string; code: string }
export interface ImportPreview {
  fatal: string | null;
  inputRows: number;
  replayedRows: number;
  rejectedRows: number;
  redactions: number;
  problems: RowProblem[];
  complaints: Complaint[];
}
function blank(fatal: string | null): ImportPreview {
  return { fatal, inputRows: 0, replayedRows: 0, rejectedRows: 0, redactions: 0, problems: [], complaints: [] };
}
interface ParsedRow { number: number; value: unknown; malformed?: boolean }
function parseRows(input: string, format: FileFormat): ParsedRow[] | string {
  if (format === 'json') {
    let parsed: unknown;
    try { parsed = JSON.parse(input); } catch { return 'malformed-json'; }
    if (!Array.isArray(parsed)) return 'expected-array';
    if (parsed.length > IMPORT_LIMITS.rows) return 'too-many-rows';
    if (parsed.length && required.some(field => !parsed.some(item => isObject(item) && Object.hasOwn(item, field)))) {
      return 'missing-required-columns';
    }
    return parsed.map((value, i) => ({ number: i + 1, value }));
  }
  if (format !== 'csv') return 'unsupported-format';
  const parsed = Papa.parse<string[]>(input, { delimiter: ',', skipEmptyLines: 'greedy', preview: IMPORT_LIMITS.rows + 2 });
  if (parsed.errors.length) return 'malformed-csv';
  const [header, ...rows] = parsed.data;
  if (!header) return 'missing-header';
  const names = header.map(name => name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return 'duplicate-headers';
  if (required.some(field => !names.includes(field))) return 'missing-required-columns';
  if (rows.length > IMPORT_LIMITS.rows) return 'too-many-rows';
  return rows.map((cells, i) => ({
    number: i + 2, value: Object.fromEntries(names.map((name, j) => [name, cells[j]])),
    malformed: cells.length !== names.length
  }));
}
const statuses: Record<string, Status> = {
  open: 'open', pending: 'open', खुला: 'open', लंबित: 'open', closed: 'closed', resolved: 'closed',
  बंद: 'closed', निस्तारित: 'closed', reopened: 'reopened', 'फिर खुला': 'reopened', 'पुनः खुला': 'reopened',
  unknown: 'unknown', अज्ञात: 'unknown'
};
const languages: Record<string, Language> = {
  hi: 'hi', hindi: 'hi', हिंदी: 'hi', हिन्दी: 'hi', en: 'en', english: 'en', अंग्रेजी: 'en',
  mixed: 'mixed', मिश्रित: 'mixed', unknown: 'unknown', अज्ञात: 'unknown'
};
function rowData(value: Record<string, unknown>, number: number, problems: RowProblem[]) {
  const problem = (field: string, code: string) => problems.push({ row: number, field, code });
  const strings: Record<string, string> = {};
  for (const key of fields) {
    const item = value[key];
    if (item != null && typeof item !== 'string') problem(key, 'expected-text');
    strings[key] = typeof item === 'string' ? item.trim().normalize('NFC') : '';
  }
  for (const field of required) if (!strings[field]) problem(field, 'required');
  const field = (key: string) => strings[key] ?? '';
  const date = field('reported_on');
  const closed = field('first_closed_on') || null;
  const reopened = field('first_reopened_on') || null;
  if (!isCivilDate(date)) problem('reported_on', 'invalid-date');
  if (closed && (!isCivilDate(closed) || closed < date)) problem('first_closed_on', 'invalid-chronology');
  if (reopened && (!isCivilDate(reopened) || !closed || reopened < closed)) problem('first_reopened_on', 'invalid-chronology');
  const stateKey = normalize(field('status'));
  if (stateKey && !Object.hasOwn(statuses, stateKey)) problem('status', 'unknown-value');
  const languageKey = normalize(field('language'));
  if (languageKey && !Object.hasOwn(languages, languageKey)) problem('language', 'unknown-value');
  for (const key of ['text', 'resolution_text']) {
    if (field(key).length > 2 * IMPORT_LIMITS.narrative || [...field(key)].length > IMPORT_LIMITS.narrative) {
      problem(key, 'too-long');
      strings[key] = '';
    }
  }
  if (field('ticket_id').length > 128) problem('ticket_id', 'too-long');
  const privacyFields = ['name', 'resident_name', 'complainant_name', 'citizen_name', 'address', 'नाम', 'पता', 'ticket_id'];
  const privateValues = privacyFields.flatMap(key => {
    const v = value[key];
    if (typeof v !== 'string') return [];
    const mark = v.trim().normalize('NFC');
    return mark.length >= 3 && mark.length <= IMPORT_LIMITS.narrative ? [mark] : [];
  }).sort((a, b) => b.length - a.length);
  const narrative = redactText(field('text'), privateValues);
  const note = redactText(field('resolution_text'), privateValues);
  if (!meaningfulText(narrative.text) || narrative.suspicious) problem('text', 'privacy-review');
  if (note.suspicious) problem('resolution_text', 'privacy-review');
  const complaint: Complaint = {
    id: '', reportedOn: date, district: districtOf(field('district')), text: narrative.text,
    language: languageKey ? languages[languageKey]! : estimateLanguage(narrative.text.replaceAll('[redacted]', '')),
    languageSource: languageKey ? 'declared' : 'script-estimate', serviceHint: departmentHint(field('service')),
    status: statuses[stateKey] ?? 'unknown', firstClosedOn: closed, firstReopenedOn: reopened,
    resolutionText: meaningfulText(note.text) ? note.text : ''
  };
  return { complaint, redactions: narrative.replacements + note.replacements };
}

export function previewImport(input: string, format: FileFormat): ImportPreview {
  if (input.length > IMPORT_LIMITS.bytes || new TextEncoder().encode(input).length > IMPORT_LIMITS.bytes) return blank('file-too-large');
  const rows = parseRows(input.replace(/^\ufeff/u, ''), format);
  if (typeof rows === 'string') return blank(rows);
  if (!rows.length) return blank('no-records');
  const preview = blank(null);
  preview.inputRows = rows.length;
  // Reconcile snapshots with original source fields only inside this call.
  const groups = new Map<string, ParsedRow[]>();
  for (const row of rows) {
    if (!isObject(row.value) || typeof row.value.ticket_id !== 'string' || !row.value.ticket_id.trim()) {
      preview.problems.push({ row: row.number, field: 'ticket_id', code: 'required-string' });
      preview.rejectedRows++;
      continue;
    }
    const id = row.value.ticket_id.trim().normalize('NFC');
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  for (const id of [...groups.keys()].sort()) {
    const group = groups.get(id)!;
    const first = group[0]!;
    const signatures = new Set(group.map(row => JSON.stringify(fields.map(key => {
      const v = (row.value as Record<string, unknown>)[key];
      return typeof v === 'string' ? v.trim().normalize('NFC') : (v ?? '');
    }))));
    if (signatures.size > 1 || group.some(row => row.malformed)) {
      const conflict = signatures.size > 1;
      for (const row of group) preview.problems.push({ row: row.number, field: conflict ? 'ticket_id' : 'row', code: conflict ? 'conflicting-id' : 'column-count' });
      preview.rejectedRows += group.length;
      continue;
    }
    const problems: RowProblem[] = [];
    const result = rowData(first.value as Record<string, unknown>, first.number, problems);
    if (problems.length) {
      for (const row of group) preview.problems.push(...problems.map(p => ({ ...p, row: row.number })));
      preview.rejectedRows += group.length;
      continue;
    }
    result.complaint.id = 'G' + String(preview.complaints.length + 1).padStart(3, '0');
    preview.complaints.push(result.complaint);
    preview.redactions += result.redactions;
    preview.replayedRows += group.length - 1;
  }
  return preview;
}

export async function previewFile(file: File): Promise<ImportPreview> {
  if (file.size > IMPORT_LIMITS.bytes) return blank('file-too-large');
  const ext = file.name.split('.').at(-1)?.toLowerCase();
  if (ext !== 'csv' && ext !== 'json') return blank('unsupported-format');
  try {
    return previewImport(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()), ext);
  } catch { return blank('unreadable-utf8'); }
}

export function commitImport(preview: ImportPreview, coverage: Coverage | null = null): Dataset {
  if (preview.fatal || !preview.complaints.length) throw new Error('No valid import to commit');
  validateCoverage(coverage);
  return { version: 'local-' + crypto.randomUUID(), origin: 'local-import', coverage, complaints: preview.complaints };
}
