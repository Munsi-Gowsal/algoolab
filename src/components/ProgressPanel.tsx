import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import { FACT_LABELS } from '../../shared/constants.js';
import type {
  DetectedMisconception,
  FactKey,
  FactStatus,
  FactVerificationMap,
} from '../../shared/types.js';

interface ProgressPanelProps {
  turnCount: number;
  maxTurns: number;
  hintsRemaining: number;
  clarificationUsed: boolean;
  misconceptions: DetectedMisconception[];
  factVerification: FactVerificationMap;
}

function FactBadge({ status }: { status: FactStatus }) {
  if (status === 'verified_correct') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (status === 'verified_incorrect') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-800">
        <XCircle className="h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
        Not correct
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
      <MinusCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
      Not established
    </span>
  );
}

export function ProgressPanel({
  turnCount,
  maxTurns,
  hintsRemaining,
  clarificationUsed,
  misconceptions,
  factVerification,
}: ProgressPanelProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const factEntries = Object.entries(factVerification) as Array<[FactKey, FactStatus]>;

  return (
    <aside
      aria-label="Learning Progress"
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      {/* Mobile compact summary bar */}
      <div className="flex items-center justify-between lg:hidden">
        <p className="text-sm font-semibold text-slate-900">
          Turn {turnCount} of {maxTurns} · {hintsRemaining}{' '}
          {hintsRemaining === 1 ? 'hint' : 'hints'} left
        </p>
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          Details
          {mobileExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className={`${mobileExpanded ? 'mt-4 block' : 'hidden'} lg:block`}>
        <h2 className="hidden border-b border-slate-100 pb-2.5 text-sm font-semibold text-slate-900 lg:block">
          Learning Progress
        </h2>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs lg:grid-cols-1">
          <div className="flex items-center justify-between rounded border border-slate-200 bg-stone-50 px-2.5 py-2">
            <dt className="text-slate-600">Turns</dt>
            <dd className="font-semibold text-slate-900">
              {turnCount} of {maxTurns}
            </dd>
          </div>
          <div className="flex items-center justify-between rounded border border-slate-200 bg-stone-50 px-2.5 py-2">
            <dt className="text-slate-600">Hints left</dt>
            <dd className="font-semibold text-slate-900">{hintsRemaining}</dd>
          </div>
          <div className="col-span-2 flex items-center justify-between rounded border border-slate-200 bg-stone-50 px-2.5 py-2 lg:col-span-1">
            <dt className="text-slate-600">Clarification (Turn 1)</dt>
            <dd className="font-semibold text-slate-900">
              {clarificationUsed ? 'Used' : turnCount === 0 ? 'Available' : 'Not used'}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Detected Misconceptions
          </h3>
          {misconceptions.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-600">None detected yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {misconceptions.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-start gap-1.5 rounded border px-2.5 py-1.5 text-xs ${
                    item.resolved
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                  }`}
                >
                  {item.resolved ? (
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    <span className="font-semibold">{item.id}:</span> {item.name}
                    {item.resolved ? ' (corrected)' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4">
          <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Fact Verification
          </h3>
          <ul className="mt-2 space-y-1.5">
            {factEntries.map(([key, status]) => (
              <li
                key={key}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 text-xs last:border-b-0"
              >
                <span className="text-slate-700">{FACT_LABELS[key]}</span>
                <FactBadge status={status} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
