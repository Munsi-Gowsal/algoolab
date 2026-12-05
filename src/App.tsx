import { RotateCcw } from 'lucide-react';
import { useTutorSession } from './hooks/useTutorSession.js';
import { PracticeStrip } from './components/PracticeStrip.js';
import { ConceptCard } from './components/ConceptCard.js';
import { TutorPanel } from './components/TutorPanel.js';
import { ProgressPanel } from './components/ProgressPanel.js';

export function App() {
  const {
    view,
    history,
    isLoading,
    errorMessage,
    responseVersion,
    startNewRun,
    submitTurn,
    showSolution,
  } = useTutorSession();

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-sm font-bold text-white">
              AL
            </span>
            <div>
              <h1 className="text-base font-bold text-slate-900">AlgoLAB</h1>
              <p className="text-xs text-slate-600">
                Binary Search · Teach, Don’t Tell
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                view.runStatus === 'ACTIVE'
                  ? 'border-blue-200 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-stone-100 text-slate-800'
              }`}
            >
              {view.runStatus === 'ACTIVE' ? 'Run Active' : 'Run Completed'}
            </span>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void startNewRun()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Start New Run
            </button>
          </div>
        </div>
      </header>

      <PracticeStrip />

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="order-2 lg:order-1 lg:col-span-3">
            <ConceptCard solution={view.solution} />
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            <TutorPanel
              view={view}
              history={history}
              isLoading={isLoading}
              errorMessage={errorMessage}
              responseVersion={responseVersion}
              onSubmit={submitTurn}
              onShowSolution={showSolution}
              onStartNewRun={startNewRun}
            />
          </div>

          <div className="order-3 lg:col-span-3">
            <ProgressPanel
              turnCount={view.turnCount}
              maxTurns={view.maxTurns}
              hintsRemaining={view.hintsRemaining}
              clarificationUsed={view.clarificationUsed}
              misconceptions={view.misconceptions}
              factVerification={view.factVerification}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
