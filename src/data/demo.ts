import records from '../../data/demo/grievances.json' with { type: 'json' };
import type { Dataset } from '../domain/contracts.ts';
import { previewImport } from '../ingest/import.ts';

export const DEMO_VERSION = 'synthetic-mp-2026-11-v1';

export function loadDemo(): Dataset {
  const preview = previewImport(JSON.stringify(records), 'json');
  if (preview.fatal || preview.rejectedRows || preview.replayedRows || !preview.complaints.length) {
    throw new Error('Bundled synthetic fixture failed validation');
  }
  return {
    version: DEMO_VERSION, origin: 'synthetic-demo',
    coverage: { from: '2026-10-01', through: '2026-11-30' },
    complaints: preview.complaints
  };
}
