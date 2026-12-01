import type { Dataset } from '../domain/contracts.ts';
import { newWorkflow, validWorkflow } from '../domain/interventions.ts';
import type { Workflow } from '../domain/interventions.ts';

type LocalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = (dataset: Dataset) => 'grievanceiq:v1:' + dataset.version;
export function loadWorkflow(dataset: Dataset, storage?: LocalStorage) {
  const empty = newWorkflow(dataset.version);
  if (dataset.origin !== 'synthetic-demo') return { state: empty, persistence: 'memory' } as const;
  try {
    const raw = (storage ?? window.localStorage).getItem(key(dataset));
    if (raw === null) return { state: empty, persistence: 'device' } as const;
    const value: unknown = JSON.parse(raw);
    if (validWorkflow(value, dataset.version)) return { state: value, persistence: 'device' } as const;
    return { state: empty, persistence: 'invalid-stored-state' } as const;
  } catch { return { state: empty, persistence: 'unavailable' } as const; }
}

export function saveWorkflow(dataset: Dataset, previous: Workflow, next: Workflow, storage?: LocalStorage) {
  if (!validWorkflow(next, dataset.version) || previous.datasetVersion !== dataset.version) throw new Error('Invalid workflow');
  if (dataset.origin !== 'synthetic-demo') return 'memory' as const;
  try {
    const target = storage ?? window.localStorage;
    const raw = target.getItem(key(dataset));
    const expected = raw ?? JSON.stringify(newWorkflow(dataset.version));
    const updated = JSON.stringify(next);
    if (expected === updated) return 'saved' as const;
    if (expected !== JSON.stringify(previous)) return 'conflict' as const;
    target.setItem(key(dataset), updated);
    return 'saved' as const;
  } catch { return 'unavailable' as const; }
}
export function clearWorkflow(dataset: Dataset, storage?: LocalStorage): boolean {
  if (dataset.origin !== 'synthetic-demo') return true;
  try { (storage ?? window.localStorage).removeItem(key(dataset)); return true; }
  catch { return false; }
}
