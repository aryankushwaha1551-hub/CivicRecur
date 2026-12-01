import { ArrowLeft, ArrowRight, Presentation, X } from 'lucide-react';
import type { NavTab } from '../labels.ts';

export interface JuryStep {
  title: string;
  caption: string;
  tab: NavTab;
  clusterId?: string;
}

export const JURY_STEPS: JuryStep[] = [
  {
    title: '1. Synthetic Demo & Affected Districts',
    caption: 'See the Synthetic demo label, date window, most affected districts, and rising 7-day problems.',
    tab: 'overview',
  },
  {
    title: '2. Hindi & English Supporting Complaints',
    caption: 'Read Hindi and English complaints on different days, duplicate checks, and reopened cases.',
    tab: 'clusters',
    clusterId: 'Bhopal/water/low-pressure',
  },
  {
    title: '3. Find the Real Problem & Plan Action',
    caption: 'Compare automatic rule-based suggestions with AI suggestions, then assign a field check.',
    tab: 'intelligence',
    clusterId: 'Bhopal/water/low-pressure',
  },
  {
    title: '4. Upload Data & Check Accuracy',
    caption: 'Preview in-browser privacy masking on CSV/JSON files and check department sorting accuracy.',
    tab: 'import-eval',
  },
];

export function JuryBar({
  stepIndex,
  onStep,
  onClose,
}: {
  stepIndex: number;
  onStep: (index: number) => void;
  onClose: () => void;
}) {
  const step = JURY_STEPS[stepIndex] ?? JURY_STEPS[0]!;
  return (
    <aside className="jury-bar" aria-label="Jury presentation walkthrough">
      <div style={{ flex: 1, minWidth: 220 }}>
        <div className="row" style={{ gap: 6, marginBottom: 3 }}>
          <Presentation size={15} />
          <strong style={{ fontSize: 13.5 }}>{step.title}</strong>
        </div>
        <p style={{ fontSize: 12.5, opacity: 0.88 }}>{step.caption}</p>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          className="btn btn-sm"
          disabled={stepIndex === 0}
          onClick={() => onStep(stepIndex - 1)}
        >
          <ArrowLeft size={14} /> Prev
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={stepIndex >= JURY_STEPS.length - 1}
          onClick={() => onStep(stepIndex + 1)}
        >
          Next <ArrowRight size={14} />
        </button>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Exit presentation mode">
          <X size={14} />
        </button>
      </div>
    </aside>
  );
}
