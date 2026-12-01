import test from 'node:test';
import assert from 'node:assert/strict';
import { commitImport, IMPORT_LIMITS, previewFile, previewImport } from '../src/ingest/import.ts';
import { redactText } from '../src/ingest/privacy.ts';
import { row } from './helpers.ts';

test('CSV with BOM, quoted fields, embedded newline and Hindi is equivalent to JSON', () => {
  const text = 'बाजार में बिजली गुल, again.\nThe sign says "closed".';
  const csv = '\ufeffticket_id,district,text,reported_on\r\nx,भोपाल,"बाजार में बिजली गुल, again.\nThe sign says ""closed"".",2026-11-21';
  const csvResult = previewImport(csv, 'csv');
  assert.equal(csvResult.fatal, null);
  assert.deepEqual(csvResult.complaints, previewImport(JSON.stringify([row('x', '2026-11-21', text, { district: 'भोपाल' })]), 'json').complaints);
  assert.equal(csvResult.complaints[0]?.language, 'mixed');
  assert.equal(csvResult.complaints[0]?.text, text);
});

test('privacy preview drops extra columns, source IDs and identifiers in both text fields', () => {
  const raw = row('SECRET-ID-999', '2026-11-21', 'पानी बंद है। मेरा नाम सीमा वर्मा है। फोन: ९८७६५४३२१०।', {
    resolution_text: 'Checked tap. Address: 44 Private Lane, email: example@invalid.test.',
    resident_name: 'Private Person', status: 'closed'
  });
  const preview = previewImport(JSON.stringify([raw]), 'json');
  assert.deepEqual(preview.problems, []);
  assert.ok(preview.redactions >= 4);
  const serialized = JSON.stringify(preview);
  for (const marker of ['SECRET-ID', 'सीमा', '९८७६५४३२१०', 'Private', 'example@invalid', 'resident_name']) {
    assert.ok(!serialized.includes(marker), marker);
  }
  assert.match(preview.complaints[0]!.text, /पानी बंद/u);
  assert.equal(preview.complaints[0]?.id, 'G001');
});

test('redactor recognizes structured Indian identifiers and conservative personal detail labels', () => {
  for (const value of ['1111 2222 3333', 'ABCDZ1234Q', '+91 98765 43210', '१२३४-५६७८-९०१२', 'My name is Test Person', 'पता: मकान ४५ गली']) {
    const out = redactText(value);
    assert.equal(out.text, '[redacted]');
    assert.equal(out.suspicious, false);
  }
  const partial = previewImport(JSON.stringify([row('bad', '2026-11-20', 'नल में रिसाव। फोन: secretword')]), 'json');
  assert.equal(partial.rejectedRows, 1);
  assert.ok(!JSON.stringify(partial).includes('secretword'));
  assert.equal(previewImport(JSON.stringify([row('bad', '2026-11-20', '111122223333')]), 'json').rejectedRows, 1);
});

test('oversize, malformed structure, duplicate headers and missing required columns fail atomically', () => {
  const examples = [
    ['{}', 'json', 'expected-array'], ['[', 'json', 'malformed-json'],
    ['[{"text":"x"}]', 'json', 'missing-required-columns'],
    ['ticket_id,reported_on,district,text,TEXT\nx,2026-11-21,Bhopal,z,z', 'csv', 'duplicate-headers'],
    ['ticket_id,reported_on,district,text\nx,2026-11-21,Bhopal,"never closed', 'csv', 'malformed-csv'],
    ['a'.repeat(IMPORT_LIMITS.bytes + 1), 'csv', 'file-too-large'],
    ['क'.repeat(350000), 'csv', 'file-too-large']
  ] as const;
  for (const [body, format, fatal] of examples) {
    const preview = previewImport(body, format);
    assert.equal(preview.fatal, fatal);
    assert.throws(() => commitImport(preview));
  }
});

test('row ceiling and valid UTF-8 are enforced before analysis', async () => {
  const data = Array.from({ length: 501 }, (_, i) => row(String(i), '2026-11-21', 'Low pressure at the tap.'));
  assert.equal(previewImport(JSON.stringify(data), 'json').fatal, 'too-many-rows');
  const csv = 'ticket_id,reported_on,district,text\n' + data.map(t => [t.ticket_id, t.reported_on, t.district, t.text].join(',')).join('\n');
  assert.equal(previewImport(csv, 'csv').fatal, 'too-many-rows');
  assert.equal((await previewFile(new File([new Uint8Array([0xff])], 'input.csv'))).fatal, 'unreadable-utf8');
  assert.equal((await previewFile(new File(['ok'], 'input.exe'))).fatal, 'unsupported-format');
  assert.equal((await previewFile(new File([JSON.stringify(data.slice(0, 1))], 'input.JSON'))).complaints.length, 1);
});

test('valid subset can be explicitly accepted, coverage and chronology are validated', () => {
  const ok = row('ok', '2024-02-29', 'नाली जाम है।', { district: 'Unlisted', origin: 'synthetic-demo', language: 'हिंदी' });
  const bad = row('bad', '2026-02-29', 'A blocked drain.', { first_closed_on: '2026-02-01' });
  const invalidReopen = row('bad2', '2026-11-02', 'A blocked drain.', { first_reopened_on: '2026-11-01' });
  const preview = previewImport(JSON.stringify([ok, bad, invalidReopen]), 'json');
  assert.equal(preview.rejectedRows, 2);
  const dataset = commitImport(preview);
  assert.equal(dataset.origin, 'local-import');
  assert.equal(dataset.complaints[0]?.district, 'Other');
  assert.equal(dataset.complaints[0]?.languageSource, 'declared');
  assert.equal(dataset.coverage, null);
  assert.throws(() => commitImport(preview, { from: '2026-11-01', through: '2026-10-10' }));
  assert.notEqual(dataset.version, commitImport(preview).version);
});

test('replays collapse, conflicting source IDs quarantine every member before masking', () => {
  const a = row('a', '2026-11-21', 'No water. Phone: 9000000001');
  const b = { ...a, text: 'No water. Phone: 9000000002' };
  const c = row('c', '2026-11-21', 'Power cut.');
  const preview = previewImport(JSON.stringify([a, { ...a }, b, c, c]), 'json');
  assert.equal(preview.inputRows, 5);
  assert.equal(preview.complaints.length, 1);
  assert.equal(preview.replayedRows, 1);
  assert.equal(preview.rejectedRows, 3);
  assert.deepEqual(preview.problems.map(p => p.code), Array(3).fill('conflicting-id'));
});

test('oversized row fields and misaligned records keep their values out of diagnostics', () => {
  const csv = 'ticket_id,reported_on,district,text\nx,2026-11-21,Bhopal,private,extra\ny,2026-11-22,Indore,Power cuts';
  const preview = previewImport(csv, 'csv');
  assert.equal(preview.rejectedRows, 1);
  assert.equal(preview.complaints.length, 1);
  assert.ok(!JSON.stringify(preview).includes('private'));
  assert.equal(previewImport(JSON.stringify([row('x', '2026-11-03', 'अ'.repeat(1001))]), 'json').rejectedRows, 1);
});
