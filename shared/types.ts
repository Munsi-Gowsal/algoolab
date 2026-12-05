export type RunStatus = 'ACTIVE' | 'COMPLETED';

export type CompletionReason =
  | 'CORRECT'
  | 'SOLUTION_REQUESTED'
  | 'FINAL_TURN_EXHAUSTED';

export type UnderstandingLabel =
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started';

export type AssistanceLevel = 'NONE' | 'CLARIFICATION' | 'HINT_1' | 'HINT_2';

export type MisconceptionId = 'M1' | 'M2' | 'M3' | 'M4';

export type FactKey =
  | 'initial_low'
  | 'initial_high'
  | 'mid_sequence'
  | 'boundary_updates'
  | 'final_index'
  | 'inspected_count';

export type FactStatus =
  | 'verified_correct'
  | 'verified_incorrect'
  | 'not_established';

export type PredictionDirection = 'left' | 'right' | 'found' | 'not_sure';

export interface PredictionInput {
  firstMidIndex?: number | null;
  firstMidValue?: number | null;
  nextAction?: PredictionDirection | null;
}

export type PredictionVerificationStatus =
  | 'verified_correct'
  | 'not_correct'
  | 'not_checked';

export interface PredictionVerification {
  firstMidIndex: PredictionVerificationStatus;
  firstMidValue: PredictionVerificationStatus;
  nextAction: PredictionVerificationStatus;
}

export interface HistoryMessage {
  role: 'learner' | 'tutor';
  text: string;
  turn?: number;
  prediction?: PredictionInput | null;
}

export interface DetectedMisconception {
  id: MisconceptionId;
  name: string;
  evidenceQuote?: string;
  resolved?: boolean;
}

export type NextStepId = 'M2' | 'M3' | 'M4' | 'M1' | 'NONE';

export interface LearningDNA {
  understands: string[];
  demonstrated: string[];
  needsImprovement: string[];
  nextStepId: NextStepId;
  nextStep: string;
}

export interface SolutionStepView {
  step: number;
  low: number;
  high: number;
  mid: number;
  value: number;
  decision: string;
}

export interface RevealedSolution {
  summary: string;
  steps: SolutionStepView[];
  finalIndex: number;
  inspectedCount: number;
  fallbackNotice?: string;
}

export interface TutorSummaryView {
  understandingLabel: UnderstandingLabel;
  evidenceNote: string;
  dna: LearningDNA;
}

export type FactVerificationMap = Record<FactKey, FactStatus>;

export interface TutorView {
  tutorMessage: string;
  turnCount: number;
  maxTurns: number;
  hintsGiven: number;
  hintsRemaining: number;
  clarificationUsed: boolean;
  runStatus: RunStatus;
  completionReason: CompletionReason | null;
  understandingLabel: UnderstandingLabel | null;
  misconceptions: DetectedMisconception[];
  factVerification: FactVerificationMap;
  predictionVerification: PredictionVerification | null;
  summary: TutorSummaryView | null;
  solution: RevealedSolution | null;
}

export type TutorAction = 'start' | 'submit' | 'show_solution';

export interface TutorRequest {
  action: TutorAction;
  token?: string;
  history?: HistoryMessage[];
  message?: string;
  prediction?: PredictionInput;
}

export type TutorErrorCode =
  | 'AI_UNAVAILABLE'
  | 'INVALID_REQUEST'
  | 'RUN_COMPLETED'
  | 'RATE_LIMITED';

export type TutorResponse =
  | {
      ok: true;
      token: string;
      view: TutorView;
      history: HistoryMessage[];
    }
  | {
      ok: false;
      code: TutorErrorCode;
      message: string;
    };
