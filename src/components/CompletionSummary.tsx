import { Award, CheckCircle2, Info } from 'lucide-react';
import type { RevealedSolution, TutorSummaryView } from '../../shared/types.js';

interface CompletionSummaryProps {
  summary: TutorSummaryView;
  solution: RevealedSolution | null;
  onStartNewRun: () => void;
}

export function CompletionSummary({
  summary,
  solution,
  onStartNewRun,
}: CompletionSummaryProps) {
  const { understandingLabel, evidenceNote, dna } = summary;

  return (
    <section
      aria-label="Run completion summary and Learning DNA"
      className="mt-4 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Understanding Label
            </p>
            <h3 className="text-base font-bold text-slate-900">
              {understandingLabel}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onStartNewRun}
          className="rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
        >
          Start New Run
        </button>
      </div>

      <p className="mt-3 text-sm text-slate-700">{evidenceNote}</p>

      <div className="mt-4 space-y-3 rounded-md border border-slate-200 bg-stone-50 p-3">
        <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
          Learning DNA (Evidence-Based)
        </h4>

        {dna.understands.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-800">Understands</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
              {dna.understands.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <p className="text-xs font-semibold text-slate-800">Demonstrated</p>
          {dna.demonstrated.length === 0 ? (
            <p className="mt-1 text-xs text-slate-600">
              No trace facts were verified during this run.
            </p>
          ) : (
            <ul className="mt-1 space-y-1">
              {dna.demonstrated.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-1.5 text-xs text-slate-700"
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {dna.needsImprovement.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-800">
              Needs improvement
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
              {dna.needsImprovement.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="border-t border-slate-200 pt-2">
          <p className="text-xs font-semibold text-slate-800">Next step</p>
          <p className="mt-1 text-xs text-slate-700">{dna.nextStep}</p>
        </div>
      </div>

      {solution && (
        <div className="mt-4 rounded-md border border-slate-200 bg-white p-3">
          {solution.fallbackNotice && (
            <p className="mb-2 flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">
              <Info className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{solution.fallbackNotice}</span>
            </p>
          )}
          <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
            Reference Solution
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
            {solution.summary}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-1.5 pr-3 font-semibold">Step</th>
                  <th className="py-1.5 pr-3 font-semibold">low</th>
                  <th className="py-1.5 pr-3 font-semibold">high</th>
                  <th className="py-1.5 pr-3 font-semibold">mid</th>
                  <th className="py-1.5 pr-3 font-semibold">arr[mid]</th>
                  <th className="py-1.5 font-semibold">Decision</th>
                </tr>
              </thead>
              <tbody className="text-slate-800">
                {solution.steps.map((step) => (
                  <tr key={step.step} className="border-b border-slate-100">
                    <td className="py-1.5 pr-3 font-mono">{step.step}</td>
                    <td className="py-1.5 pr-3 font-mono">{step.low}</td>
                    <td className="py-1.5 pr-3 font-mono">{step.high}</td>
                    <td className="py-1.5 pr-3 font-mono">{step.mid}</td>
                    <td className="py-1.5 pr-3 font-mono">{step.value}</td>
                    <td className="py-1.5">{step.decision}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
