import { DEPARTMENTS, ratio } from '../src/domain/contracts.ts';
import type { Department } from '../src/domain/contracts.ts';

export interface Prediction { id: string; expected: Department; predicted: Department; language: string }
export function classificationMetrics(rows: Prediction[]) {
  const perClass = DEPARTMENTS.map(department => {
    const support = rows.filter(r => r.expected === department).length;
    const predicted = rows.filter(r => r.predicted === department).length;
    const tp = rows.filter(r => r.expected === department && r.predicted === department).length;
    const fp = predicted - tp;
    const fn = support - tp;
    return { department, support, tp, fp, fn, precision: ratio(tp, tp + fp).value,
      recall: ratio(tp, tp + fn).value, f1: ratio(2 * tp, 2 * tp + fp + fn).value };
  });
  const supported = perClass.filter(c => c.support > 0);
  const average = (values: number[]) => values.length ? values.reduce((sum, x) => sum + x, 0) / values.length : null;
  const tp = perClass.reduce((sum, c) => sum + c.tp, 0);
  const fp = perClass.reduce((sum, c) => sum + c.fp, 0);
  const fn = perClass.reduce((sum, c) => sum + c.fn, 0);
  return {
    samples: rows.length, correct: tp, perClass,
    macro: {
      // A supported class with no predicted positives contributes zero precision to the macro mean.
      precision: average(supported.map(c => c.precision ?? 0)), recall: average(supported.map(c => c.recall!)),
      f1: average(supported.map(c => c.f1!))
    },
    micro: { precision: ratio(tp, tp + fp).value, recall: ratio(tp, tp + fn).value, f1: ratio(2 * tp, 2 * tp + fp + fn).value }
  };
}
