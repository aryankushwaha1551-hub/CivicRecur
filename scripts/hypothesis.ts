import { mkdir, open, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { createHandler } from '../server/endpoint.ts';
import { analyzeDataset } from '../src/analysis/analyze.ts';
import { loadDemo } from '../src/data/demo.ts';
import { evidencePacket, validateCandidate } from '../src/domain/hypotheses.ts';
import { isObject } from '../src/domain/contracts.ts';

async function run() {
  const [command = 'list', clusterId = ''] = process.argv.slice(2);
  const dataset = loadDemo();
  const analysis = analyzeDataset(dataset);
  if (command === 'list') {
    for (const c of analysis.clusters.filter(c => c.recurring)) console.log(c.id);
    return;
  }
  const packet = evidencePacket(analysis, clusterId);
  if (!packet || !['generate', 'approve'].includes(command)) throw new Error('Use list, generate <listed-cluster> or approve <listed-cluster>.');
  const folder = new URL('../private/', import.meta.url);
  const file = new URL(clusterId.replaceAll('/', '--') + '.json', folder);
  if (command === 'generate') {
    const token = process.env.HYPOTHESIS_OPERATOR_TOKEN;
    if (!token || !process.env.GEMINI_API_KEY || process.env.GEMINI_ENABLED !== 'true') throw new Error('Free-tier operator generation is disabled or unconfigured.');
    const handler = createHandler({ GEMINI_ENABLED: 'true', GEMINI_API_KEY: process.env.GEMINI_API_KEY, HYPOTHESIS_OPERATOR_TOKEN: token });
    const response = await handler(new Request('http://localhost/api/hypothesis', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({ datasetVersion: dataset.version, clusterId })
    }));
    const body = await response.json();
    if (body.mode !== 'pending-human' || !await validateCandidate(body.candidate, packet)) {
      throw new Error('No candidate generated. Status: ' + (body.reason ?? body.error ?? response.status));
    }
    await mkdir(folder, { recursive: true });
    await writeFile(file, JSON.stringify(body.candidate, null, 2) + '\n');
    console.log('Saved a private pending candidate for', clusterId);
    return;
  }
  if (!process.stdin.isTTY) throw new Error('Approval requires interactive human review.');
  const candidate: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (!isObject(candidate) || !await validateCandidate(candidate, packet)) throw new Error('Stale or invalid candidate.');
  console.log(JSON.stringify(candidate, null, 2));
  for (const e of packet.evidence) {
    const ticket = dataset.complaints.find(t => t.id === e.complaintId)!;
    console.log(ticket.id, ticket.reportedOn, ticket.text);
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('Check every cited report, the tentative mechanism, the alternative, uncertainty and the proposed verification. Leave unsupported claims pending.');
    if (await prompt.question('To attest to your human review, enter APPROVE ' + clusterId + ': ') !== 'APPROVE ' + clusterId) {
      console.log('Candidate remains private and pending.'); return;
    }
  } finally { prompt.close(); }
  const lock = new URL('review.lock', folder);
  const handle = await open(lock, 'wx');
  try {
    const registry = new URL('../data/reviewed/hypotheses.json', import.meta.url);
    const entries: unknown = JSON.parse(await readFile(registry, 'utf8'));
    if (!Array.isArray(entries)) throw new Error('Invalid review registry');
    const kept = entries.filter(entry => !(entry.candidate?.clusterId === clusterId && entry.candidate?.datasetVersion === dataset.version));
    kept.push({ candidate, decision: 'approved', reviewerType: 'human', reviewedAt: new Date().toISOString() });
    const temp = new URL('reviewed.tmp', folder);
    await writeFile(temp, JSON.stringify(kept, null, 2) + '\n');
    await rename(temp, registry);
    console.log('Saved the human-approved artifact. Rebuild to include it.');
  } finally { await handle.close(); await unlink(lock); }
}
run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Hypothesis operation failed.');
  process.exitCode = 1;
});
