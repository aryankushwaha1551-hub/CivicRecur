import { analyzeDataset } from '../analysis/analyze.ts';
import type { Dataset } from '../domain/contracts.ts';

self.onmessage = ({ data }: MessageEvent<{ dataset: Dataset; asOf?: string }>) => {
  try { self.postMessage({ ok: true, analysis: analyzeDataset(data.dataset, data.asOf) }); }
  catch { self.postMessage({ ok: false }); }
};
