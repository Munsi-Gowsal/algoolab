import type {
  FactVerificationMap,
  PredictionDirection,
  PredictionInput,
  PredictionVerification,
  PredictionVerificationStatus,
} from '../../shared/types.js';

export type StepDecision = 'found' | 'go_right' | 'go_left';

export interface TraceStep {
  step: number;
  low: number;
  high: number;
  mid: number;
  value: number;
  decision: StepDecision;
  nextLow: number;
  nextHigh: number;
}

export interface BoundaryUpdate {
  variable: 'low' | 'high';
  value: number;
}

export interface BinarySearchTrace {
  initialLow: number;
  initialHigh: number;
  steps: TraceStep[];
  mids: number[];
  updates: BoundaryUpdate[];
  finalIndex: number;
  inspectedCount: number;
}

export interface ExtractedTrace {
  initial_low: number | null;
  initial_high: number | null;
  mids: number[] | null;
  updates: BoundaryUpdate[] | null;
  final_index: number | null;
  inspected_count: number | null;
}

export interface ExtractedClaims {
  sorted_input_reason: boolean;
  sorted_input_quote: string | null;
  first_direction: 'left' | 'right' | 'found' | null;
  stop_rule_claim: string | null;
}

/**
 * Deterministic binary search tracer used as ground truth on the server.
 */
export function traceBinarySearch(
  arr: readonly number[],
  target: number,
): BinarySearchTrace {
  const initialLow = 0;
  const initialHigh = arr.length - 1;
  const steps: TraceStep[] = [];
  const mids: number[] = [];
  const updates: BoundaryUpdate[] = [];

  if (arr.length === 0) {
    return {
      initialLow,
      initialHigh,
      steps,
      mids,
      updates,
      finalIndex: -1,
      inspectedCount: 0,
    };
  }

  let low = initialLow;
  let high = initialHigh;
  let finalIndex = -1;
  let stepNumber = 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = arr[mid];
    mids.push(mid);

    if (value === target) {
      steps.push({
        step: stepNumber,
        low,
        high,
        mid,
        value,
        decision: 'found',
        nextLow: low,
        nextHigh: high,
      });
      finalIndex = mid;
      break;
    }

    if (value < target) {
      const nextLow = mid + 1;
      steps.push({
        step: stepNumber,
        low,
        high,
        mid,
        value,
        decision: 'go_right',
        nextLow,
        nextHigh: high,
      });
      updates.push({ variable: 'low', value: nextLow });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      steps.push({
        step: stepNumber,
        low,
        high,
        mid,
        value,
        decision: 'go_left',
        nextLow: low,
        nextHigh,
      });
      updates.push({ variable: 'high', value: nextHigh });
      high = nextHigh;
    }

    stepNumber += 1;
  }

  return {
    initialLow,
    initialHigh,
    steps,
    mids,
    updates,
    finalIndex,
    inspectedCount: steps.length,
  };
}

/**
 * Verify extracted structured trace claims against the canonical binary search trace.
 * Missing facts are always marked `not_established` (never `verified_incorrect`).
 */
export function verifyTrace(
  extracted: ExtractedTrace,
  canonical: BinarySearchTrace,
): FactVerificationMap {
  const initial_low =
    extracted.initial_low === null
      ? 'not_established'
      : extracted.initial_low === canonical.initialLow
        ? 'verified_correct'
        : 'verified_incorrect';

  const initial_high =
    extracted.initial_high === null
      ? 'not_established'
      : extracted.initial_high === canonical.initialHigh
        ? 'verified_correct'
        : 'verified_incorrect';

  let mid_sequence: FactVerificationMap['mid_sequence'] = 'not_established';
  if (extracted.mids !== null && extracted.mids.length > 0) {
    if (extracted.mids.length > canonical.mids.length) {
      mid_sequence = 'verified_incorrect';
    } else {
      const allMatchPrefix = extracted.mids.every(
        (m, idx) => m === canonical.mids[idx],
      );
      if (!allMatchPrefix) {
        mid_sequence = 'verified_incorrect';
      } else if (extracted.mids.length === canonical.mids.length) {
        mid_sequence = 'verified_correct';
      } else {
        mid_sequence = 'not_established';
      }
    }
  }

  let boundary_updates: FactVerificationMap['boundary_updates'] = 'not_established';
  if (extracted.updates !== null && extracted.updates.length > 0) {
    if (extracted.updates.length > canonical.updates.length) {
      boundary_updates = 'verified_incorrect';
    } else {
      const allMatchPrefix = extracted.updates.every(
        (upd, idx) =>
          upd.variable === canonical.updates[idx].variable &&
          upd.value === canonical.updates[idx].value,
      );
      if (!allMatchPrefix) {
        boundary_updates = 'verified_incorrect';
      } else if (extracted.updates.length === canonical.updates.length) {
        boundary_updates = 'verified_correct';
      } else {
        boundary_updates = 'not_established';
      }
    }
  }

  const final_index =
    extracted.final_index === null
      ? 'not_established'
      : extracted.final_index === canonical.finalIndex
        ? 'verified_correct'
        : 'verified_incorrect';

  const inspected_count =
    extracted.inspected_count === null
      ? 'not_established'
      : extracted.inspected_count === canonical.inspectedCount
        ? 'verified_correct'
        : 'verified_incorrect';

  return {
    initial_low,
    initial_high,
    mid_sequence,
    boundary_updates,
    final_index,
    inspected_count,
  };
}

function decisionToDirection(decision: StepDecision): PredictionDirection {
  if (decision === 'go_left') return 'left';
  if (decision === 'go_right') return 'right';
  return 'found';
}

/**
 * Verify optional Predict Before Reveal inputs against step 1 of the canonical trace.
 */
export function verifyPrediction(
  prediction: PredictionInput | null | undefined,
  canonical: BinarySearchTrace,
): PredictionVerification | null {
  if (!prediction) return null;

  const hasMidIndex =
    prediction.firstMidIndex !== undefined && prediction.firstMidIndex !== null;
  const hasMidValue =
    prediction.firstMidValue !== undefined && prediction.firstMidValue !== null;
  const hasNextAction =
    prediction.nextAction !== undefined && prediction.nextAction !== null;

  if (!hasMidIndex && !hasMidValue && !hasNextAction) {
    return null;
  }

  const step0 = canonical.steps[0];
  if (!step0) {
    return {
      firstMidIndex: 'not_checked',
      firstMidValue: 'not_checked',
      nextAction: 'not_checked',
    };
  }

  const firstMidIndex: PredictionVerificationStatus = !hasMidIndex
    ? 'not_checked'
    : prediction.firstMidIndex === step0.mid
      ? 'verified_correct'
      : 'not_correct';

  const firstMidValue: PredictionVerificationStatus = !hasMidValue
    ? 'not_checked'
    : prediction.firstMidValue === step0.value
      ? 'verified_correct'
      : 'not_correct';

  const expectedDirection = decisionToDirection(step0.decision);
  let nextAction: PredictionVerificationStatus = 'not_checked';
  if (hasNextAction && prediction.nextAction !== 'not_sure') {
    nextAction =
      prediction.nextAction === expectedDirection
        ? 'verified_correct'
        : 'not_correct';
  }

  return {
    firstMidIndex,
    firstMidValue,
    nextAction,
  };
}

export function hasAnyVerifiedIncorrect(
  facts: FactVerificationMap,
  predictionVerification: PredictionVerification | null,
): boolean {
  const factWrong = Object.values(facts).some((s) => s === 'verified_incorrect');
  if (factWrong) return true;
  if (!predictionVerification) return false;
  return (
    predictionVerification.firstMidIndex === 'not_correct' ||
    predictionVerification.firstMidValue === 'not_correct' ||
    predictionVerification.nextAction === 'not_correct'
  );
}

export function areAllOfficialFactsVerified(facts: FactVerificationMap): boolean {
  return (
    facts.initial_low === 'verified_correct' &&
    facts.initial_high === 'verified_correct' &&
    facts.mid_sequence === 'verified_correct' &&
    facts.boundary_updates === 'verified_correct' &&
    facts.final_index === 'verified_correct' &&
    facts.inspected_count === 'verified_correct'
  );
}

/**
 * Deterministic M2 (Middle-index calculation) detector.
 */
export function detectM2Error(
  facts: FactVerificationMap,
  predictionVerification: PredictionVerification | null,
): boolean {
  return (
    facts.mid_sequence === 'verified_incorrect' ||
    predictionVerification?.firstMidIndex === 'not_correct' ||
    predictionVerification?.firstMidValue === 'not_correct'
  );
}

/**
 * Deterministic M3 (Boundary update or direction) detector.
 */
export function detectM3Error(
  facts: FactVerificationMap,
  predictionVerification: PredictionVerification | null,
  claims: ExtractedClaims | null,
  canonical: BinarySearchTrace,
): boolean {
  if (facts.boundary_updates === 'verified_incorrect') return true;
  if (predictionVerification?.nextAction === 'not_correct') return true;
  const step0 = canonical.steps[0];
  if (step0 && claims?.first_direction) {
    const expected = decisionToDirection(step0.decision);
    if (claims.first_direction !== expected) return true;
  }
  return false;
}

const M4_TRAP_REGEX =
  /\b(?:stops?|halting|halt|end|ends|terminate|terminates|exit|exits)\s+(?:when|if|once|at)\s+low\s*(?:===?|is|=|equals?)\s*high\b|\bwhile\s*\(?\s*low\s*<\s*high\b|\blow\s*<\s*high\s+(?:only|stop)/i;

/**
 * Deterministic M4 (Stopping condition) detector, including the classic `low == high` trap.
 */
export function detectM4Error(
  facts: FactVerificationMap,
  claims: ExtractedClaims | null,
  learnerText: string,
): boolean {
  if (
    facts.final_index === 'verified_incorrect' ||
    facts.inspected_count === 'verified_incorrect'
  ) {
    return true;
  }
  const combined = `${claims?.stop_rule_claim ?? ''} ${learnerText}`;
  return M4_TRAP_REGEX.test(combined);
}

const WORD_NUMBER_MAP: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

/**
 * Extract all integers grounded in the learner's text (digits or number words zero..nine).
 * Used per PRD §6.3 to ensure Gemini cannot hallucinate trace numbers the learner never wrote.
 */
export function extractGroundedIntegers(text: string): Set<number> {
  const result = new Set<number>();
  const digitMatches = text.match(/-?\d+/g);
  if (digitMatches) {
    for (const m of digitMatches) {
      const parsed = Number.parseInt(m, 10);
      if (Number.isSafeInteger(parsed)) {
        result.add(parsed);
      }
    }
  }
  const lower = text.toLowerCase();
  for (const [word, num] of Object.entries(WORD_NUMBER_MAP)) {
    const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
    if (wordRegex.test(lower)) {
      result.add(num);
    }
  }
  return result;
}

/**
 * Filter Gemini's extracted trace so every integer must appear in the learner's messages.
 */
export function groundExtractedTrace(
  raw: ExtractedTrace,
  allLearnerText: string,
): ExtractedTrace {
  const grounded = extractGroundedIntegers(allLearnerText);

  const initial_low =
    raw.initial_low !== null && grounded.has(raw.initial_low)
      ? raw.initial_low
      : null;

  const initial_high =
    raw.initial_high !== null && grounded.has(raw.initial_high)
      ? raw.initial_high
      : null;

  const mids =
    raw.mids && raw.mids.length > 0
      ? raw.mids.filter((m) => grounded.has(m))
      : null;

  const updates =
    raw.updates && raw.updates.length > 0
      ? raw.updates.filter((u) => grounded.has(u.value))
      : null;

  const final_index =
    raw.final_index !== null && grounded.has(raw.final_index)
      ? raw.final_index
      : null;

  const inspected_count =
    raw.inspected_count !== null && grounded.has(raw.inspected_count)
      ? raw.inspected_count
      : null;

  return {
    initial_low,
    initial_high,
    mids: mids && mids.length > 0 ? mids : null,
    updates: updates && updates.length > 0 ? updates : null,
    final_index,
    inspected_count,
  };
}
