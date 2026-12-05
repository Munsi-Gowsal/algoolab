import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import type {
  PredictionDirection,
  PredictionInput,
  PredictionVerification,
  PredictionVerificationStatus,
} from '../../shared/types.js';

interface PredictionPanelProps {
  expanded: boolean;
  onToggle: () => void;
  prediction: PredictionInput;
  onChange: (next: PredictionInput) => void;
  verification: PredictionVerification | null;
  disabled: boolean;
}

function PredictionBadge({ status }: { status: PredictionVerificationStatus }) {
  if (status === 'verified_correct') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
        Verified correct
      </span>
    );
  }
  if (status === 'not_correct') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-800">
        <XCircle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
        Not correct
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
      <MinusCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      Not checked
    </span>
  );
}

export function PredictionPanel({
  expanded,
  onToggle,
  prediction,
  onChange,
  verification,
  disabled,
}: PredictionPanelProps) {
  const parseOptionalInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  return (
    <div className="rounded-md border border-slate-200 bg-stone-50">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls="prediction-panel-body"
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span>Add a prediction (optional)</span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-600" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-600" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div id="prediction-panel-body" className="border-t border-slate-200 p-3">
          <p className="mb-3 text-xs text-slate-600">
            Predict the first middle check before submitting. Sent with your explanation as one turn.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="pred-mid-index"
                className="block text-xs font-medium text-slate-800"
              >
                My first mid index
              </label>
              <input
                id="pred-mid-index"
                type="number"
                min={0}
                max={8}
                disabled={disabled}
                value={prediction.firstMidIndex ?? ''}
                onChange={(e) =>
                  onChange({
                    ...prediction,
                    firstMidIndex: parseOptionalInt(e.target.value),
                  })
                }
                placeholder="0 to 8"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="pred-mid-value"
                className="block text-xs font-medium text-slate-800"
              >
                Value at that index
              </label>
              <input
                id="pred-mid-value"
                type="number"
                disabled={disabled}
                value={prediction.firstMidValue ?? ''}
                onChange={(e) =>
                  onChange({
                    ...prediction,
                    firstMidValue: parseOptionalInt(e.target.value),
                  })
                }
                placeholder="Array value"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="pred-next-action"
                className="block text-xs font-medium text-slate-800"
              >
                What happens next
              </label>
              <select
                id="pred-next-action"
                disabled={disabled}
                value={prediction.nextAction ?? ''}
                onChange={(e) =>
                  onChange({
                    ...prediction,
                    nextAction: e.target.value
                      ? (e.target.value as PredictionDirection)
                      : null,
                  })
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              >
                <option value="">Select...</option>
                <option value="left">Search left half</option>
                <option value="right">Search right half</option>
                <option value="found">Matches target (stop)</option>
                <option value="not_sure">Not sure</option>
              </select>
            </div>
          </div>

          {verification && (
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-200 pt-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600">Mid index:</span>
                <PredictionBadge status={verification.firstMidIndex} />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600">Value:</span>
                <PredictionBadge status={verification.firstMidValue} />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600">Next direction:</span>
                <PredictionBadge status={verification.nextAction} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
