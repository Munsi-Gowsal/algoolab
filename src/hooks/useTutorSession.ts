import { useCallback, useEffect, useState } from 'react';
import type {
  HistoryMessage,
  PredictionInput,
  TutorView,
} from '../../shared/types.js';
import { MAX_TURNS, createInitialFactVerification } from '../../shared/constants.js';
import { postTutorRequest } from '../api/tutorClient.js';

const INITIAL_FALLBACK_VIEW: TutorView = {
  tutorMessage:
    'Explain step by step how Binary Search finds 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. You can also add an optional first-step prediction below.',
  turnCount: 0,
  maxTurns: MAX_TURNS,
  hintsGiven: 0,
  hintsRemaining: 2,
  clarificationUsed: false,
  runStatus: 'ACTIVE',
  completionReason: null,
  understandingLabel: null,
  misconceptions: [],
  factVerification: createInitialFactVerification(),
  predictionVerification: null,
  summary: null,
  solution: null,
};

export interface UseTutorSessionResult {
  token: string;
  view: TutorView;
  history: HistoryMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  responseVersion: number;
  startNewRun: () => Promise<void>;
  submitTurn: (message: string, prediction?: PredictionInput) => Promise<boolean>;
  showSolution: () => Promise<void>;
}

function normalizePrediction(pred?: PredictionInput): PredictionInput | null {
  if (!pred) return null;
  const firstMidIndex = pred.firstMidIndex ?? null;
  const firstMidValue = pred.firstMidValue ?? null;
  const nextAction = pred.nextAction ?? null;
  if (firstMidIndex === null && firstMidValue === null && nextAction === null) {
    return null;
  }
  return { firstMidIndex, firstMidValue, nextAction };
}

export function useTutorSession(): UseTutorSessionResult {
  const [token, setToken] = useState<string>('');
  const [view, setView] = useState<TutorView>(INITIAL_FALLBACK_VIEW);
  const [history, setHistory] = useState<HistoryMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [responseVersion, setResponseVersion] = useState<number>(0);

  const startNewRun = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    const res = await postTutorRequest({ action: 'start' });
    setIsLoading(false);
    if (res.ok) {
      setToken(res.token);
      setView(res.view);
      setHistory(res.history);
      setResponseVersion((v) => v + 1);
    } else {
      setErrorMessage(res.message);
    }
  }, []);

  useEffect(() => {
    void startNewRun();
  }, [startNewRun]);

  const submitTurn = useCallback(
    async (message: string, prediction?: PredictionInput): Promise<boolean> => {
      if (!token || view.runStatus === 'COMPLETED' || isLoading) {
        return false;
      }
      setIsLoading(true);
      setErrorMessage(null);

      const normalizedPred = normalizePrediction(prediction);
      const res = await postTutorRequest({
        action: 'submit',
        token,
        history,
        message,
        ...(normalizedPred ? { prediction: normalizedPred } : {}),
      });

      setIsLoading(false);
      if (!res.ok) {
        setErrorMessage(res.message);
        return false;
      }

      setToken(res.token);
      setView(res.view);
      setHistory(res.history);
      setResponseVersion((v) => v + 1);
      return true;
    },
    [token, view.runStatus, isLoading, history],
  );

  const showSolution = useCallback(async () => {
    if (!token || view.runStatus === 'COMPLETED' || isLoading) {
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);

    const res = await postTutorRequest({
      action: 'show_solution',
      token,
      history,
    });

    setIsLoading(false);
    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }

    setToken(res.token);
    setView(res.view);
    setHistory(res.history);
    setResponseVersion((v) => v + 1);
  }, [token, view.runStatus, isLoading, history]);

  return {
    token,
    view,
    history,
    isLoading,
    errorMessage,
    responseVersion,
    startNewRun,
    submitTurn,
    showSolution,
  };
}
