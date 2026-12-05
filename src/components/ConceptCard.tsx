import { BookOpen } from 'lucide-react';
import { CONCEPT_CARD } from '../../shared/constants.js';
import type { RevealedSolution } from '../../shared/types.js';

interface ConceptCardProps {
  solution: RevealedSolution | null;
}

export function ConceptCard({ solution }: ConceptCardProps) {
  return (
    <aside
      aria-label="Binary Search Concept Card"
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
        <BookOpen className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-900">
          {CONCEPT_CARD.title}
        </h2>
      </div>

      <div className="space-y-3 text-sm text-slate-700">
        <div className="rounded-md border border-slate-200 bg-stone-50 p-2.5">
          <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Prerequisite
          </p>
          <p className="mt-1 text-slate-800">{CONCEPT_CARD.prerequisite}</p>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Core Rules
          </p>
          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
            {CONCEPT_CARD.algorithmRules.map((rule, index) => (
              <li key={index}>{rule}</li>
            ))}
          </ol>
        </div>

        <div className="rounded-md border border-slate-200 bg-stone-50 p-2.5 text-xs">
          <p className="font-semibold text-slate-800">Complexity</p>
          <p className="mt-1 text-slate-700">Time: {CONCEPT_CARD.complexity.time}</p>
          <p className="text-slate-700">Space: {CONCEPT_CARD.complexity.space}</p>
        </div>

        <p className="text-xs leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-800">Extension: </span>
          {CONCEPT_CARD.absentExtension}
        </p>

        {solution && (
          <div className="border-t border-slate-200 pt-3">
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              Reference Trace (Revealed)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-1 pr-2 font-semibold">#</th>
                    <th className="py-1 pr-2 font-semibold">low</th>
                    <th className="py-1 pr-2 font-semibold">high</th>
                    <th className="py-1 pr-2 font-semibold">mid</th>
                    <th className="py-1 font-semibold">val</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-slate-800">
                  {solution.steps.map((step) => (
                    <tr key={step.step} className="border-b border-slate-100">
                      <td className="py-1 pr-2">{step.step}</td>
                      <td className="py-1 pr-2">{step.low}</td>
                      <td className="py-1 pr-2">{step.high}</td>
                      <td className="py-1 pr-2">{step.mid}</td>
                      <td className="py-1">{step.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-700">
              Returned index: <span className="font-mono font-semibold">{solution.finalIndex}</span> ·
              Inspected: <span className="font-mono font-semibold">{solution.inspectedCount}</span>
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
