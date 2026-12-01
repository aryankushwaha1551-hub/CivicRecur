import { analyzeDataset } from '../analysis/analyze.ts';
import type { Analysis, Dataset } from '../domain/contracts.ts';

export async function analyzeInWorker(dataset: Dataset, asOf?: string, signal?: AbortSignal): Promise<Analysis> {
  signal?.throwIfAborted();
  if (typeof Worker === 'undefined') return analyzeDataset(dataset, asOf);
  const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<Analysis>((resolve, reject) => {
      const abort = () => reject(new DOMException('Analysis cancelled', 'AbortError'));
      signal?.addEventListener('abort', abort, { once: true });
      worker.onmessage = ({ data }) => {
        signal?.removeEventListener('abort', abort);
        if (data.ok) resolve(data.analysis);
        else reject(new Error('Analysis failed for this dataset or date'));
      };
      worker.onerror = () => {
        signal?.removeEventListener('abort', abort);
        reject(new Error('Analysis worker unavailable'));
      };
      worker.postMessage({ dataset, asOf });
    });
  } finally { worker.terminate(); }
}
