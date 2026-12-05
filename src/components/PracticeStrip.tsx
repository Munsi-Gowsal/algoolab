import { PRACTICE_ARRAY, PRACTICE_TARGET } from '../../shared/constants.js';

export function PracticeStrip() {
  return (
    <section
      aria-label="Practice problem array and target"
      className="sticky top-0 z-20 border-b border-slate-200 bg-white py-3 shadow-xs"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Array
          </span>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="list"
            aria-label="Sorted practice array elements with indices"
          >
            {PRACTICE_ARRAY.map((value, index) => (
              <div
                key={index}
                role="listitem"
                className="flex flex-col items-center rounded border border-slate-200 bg-stone-50 px-2 py-1"
              >
                <span className="font-mono text-sm font-semibold text-slate-900">
                  {value}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  idx {index}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5">
          <span className="text-xs font-semibold tracking-wide text-blue-800 uppercase">
            Target
          </span>
          <span className="font-mono text-base font-bold text-blue-900">
            {PRACTICE_TARGET}
          </span>
        </div>
      </div>
    </section>
  );
}
