import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, Send } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../../shared/constants.js';
import type {
  HistoryMessage,
  PredictionInput,
  TutorView,
} from '../../shared/types.js';
import { PredictionPanel } from './PredictionPanel.js';
import { CompletionSummary } from './CompletionSummary.js';

interface TutorPanelProps {
  view: TutorView;
  history: HistoryMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  responseVersion: number;
  onSubmit: (message: string, prediction?: PredictionInput) => Promise<boolean>;
  onShowSolution: () => Promise<void>;
  onStartNewRun: () => Promise<void>;
}

export function TutorPanel({
  view,
  history,
  isLoading,
  errorMessage,
  responseVersion,
  onSubmit,
  onShowSolution,
  onStartNewRun,
}: TutorPanelProps) {
  const [message, setMessage] = useState('');
  const [predictionExpanded, setPredictionExpanded] = useState(false);
  const [prediction, setPrediction] = useState<PredictionInput>({});
  const latestTutorRef = useRef<HTMLDivElement | null>(null);

  const isCompleted = view.runStatus === 'COMPLETED';

  // Move focus to the newest tutor message after each response (PRD §11 a11y).
  useEffect(() => {
    if (responseVersion > 0 && latestTutorRef.current) {
      latestTutorRef.current.focus();
    }
  }, [responseVersion]);

  // Clear draft and optional prediction when a brand-new run starts.
  useEffect(() => {
    if (view.turnCount === 0 && history.length === 0) {
      setMessage('');
      setPrediction({});
    }
  }, [view.turnCount, history.length]);

  const handleSubmit = async () => {
    if (isLoading || isCompleted) return;
    const submitted = await onSubmit(message, prediction);
    if (submitted) {
      setMessage('');
      setPrediction({});
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const tutorMessages = history.filter((m) => m.role === 'tutor');
  const lastTutorIdx =
    tutorMessages.length > 0 ? history.lastIndexOf(tutorMessages[tutorMessages.length - 1]) : -1;

  return (
    <section
      aria-label="Binary Search Socratic Tutor"
      className="flex flex-col rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 border-b border-slate-100 pb-2.5">
        <h2 className="text-sm font-semibold text-slate-900">Tutor Session</h2>
      </div>

      {/* Conversation thread with aria-live="polite" */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="space-y-3"
      >
        {history.length === 0 ? (
          <div
            ref={latestTutorRef}
            tabIndex={-1}
            className="rounded-md border border-slate-200 bg-stone-50 p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <p className="mb-1 text-xs font-semibold tracking-wide text-blue-800 uppercase">
              AlgoLAB
            </p>
            <p className="leading-relaxed whitespace-pre-wrap">{view.tutorMessage}</p>
          </div>
        ) : (
          history.map((entry, idx) => {
            const isNewestTutor = idx === lastTutorIdx;
            if (entry.role === 'learner') {
              return (
                <div
                  key={idx}
                  className="ml-6 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-slate-900"
                >
                  <p className="mb-1 text-xs font-semibold tracking-wide text-blue-900 uppercase">
                    You (Turn {entry.turn ?? ''})
                  </p>
                  <p className="leading-relaxed whitespace-pre-wrap">
                    {entry.text || '(Empty submission)'}
                  </p>
                  {entry.prediction && (
                    <p className="mt-1.5 text-xs text-slate-700">
                      Prediction: mid index{' '}
                      <span className="font-mono">
                        {entry.prediction.firstMidIndex ?? '—'}
                      </span>
                      , value{' '}
                      <span className="font-mono">
                        {entry.prediction.firstMidValue ?? '—'}
                      </span>
                      , next{' '}
                      <span className="font-mono">
                        {entry.prediction.nextAction ?? '—'}
                      </span>
                    </p>
                  )}
                </div>
              );
            }
            return (
              <div
                key={idx}
                ref={isNewestTutor ? latestTutorRef : undefined}
                tabIndex={isNewestTutor ? -1 : undefined}
                className="mr-6 rounded-md border border-slate-200 bg-stone-50 p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <p className="mb-1 text-xs font-semibold tracking-wide text-blue-800 uppercase">
                  AlgoLAB
                </p>
                <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
              </div>
            );
          })
        )}

        {isLoading && (
          <p
            role="status"
            className="text-xs font-medium text-slate-600"
          >
            Evaluating your trace...
          </p>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-3 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}

      {!isCompleted ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="mt-4 space-y-3 border-t border-slate-100 pt-4"
        >
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="learner-explanation"
                className="block text-sm font-medium text-slate-900"
              >
                Your Binary Search explanation
              </label>
              <span className="text-xs text-slate-500">
                {message.length}/{MAX_MESSAGE_LENGTH}
              </span>
            </div>
            <textarea
              id="learner-explanation"
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={isLoading}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe low, high, middle index calculations, comparisons with 31, boundary updates, and when the search stops..."
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
            <p className="mt-1 text-xs text-slate-600">
              An empty submission uses a turn. Press Ctrl+Enter or Cmd+Enter to submit.
            </p>
          </div>

          <PredictionPanel
            expanded={predictionExpanded}
            onToggle={() => setPredictionExpanded((prev) => !prev)}
            prediction={prediction}
            onChange={setPrediction}
            verification={view.predictionVerification}
            disabled={isLoading}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Submit Explanation
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void onShowSolution()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              Show Solution
            </button>
          </div>

          <p className="text-[11px] text-slate-500">
            Privacy notice: Do not enter personal or sensitive information. Sessions are stateless with no accounts or saved learner profiles.
          </p>
        </form>
      ) : (
        view.summary && (
          <CompletionSummary
            summary={view.summary}
            solution={view.solution}
            onStartNewRun={() => void onStartNewRun()}
          />
        )
      )}
    </section>
  );
}
