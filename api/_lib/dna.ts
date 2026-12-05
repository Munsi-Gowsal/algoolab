import type {
  DetectedMisconception,
  FactVerificationMap,
  LearningDNA,
  NextStepId,
  PredictionVerification,
  UnderstandingLabel,
} from '../../shared/types.js';
import { FACT_LABELS, MISCONCEPTION_NAMES } from '../../shared/constants.js';

const DEFAULT_NEXT_STEPS: Record<NextStepId, string> = {
  M2: 'Practice computing mid = floor((low + high) / 2) by hand on a 5-element sorted array.',
  M3: 'Trace a binary search where the target sits in the left half so you practice updating high = mid - 1.',
  M4: 'Trace searching for an absent target to see why the loop continues when low == high and stops only when low > high.',
  M1: 'Explain in one sentence why binary search fails if the input array is not sorted.',
  NONE: 'Extend your trace to an absent target using the Concept Card rule to confirm what happens when low > high.',
};

export interface BuildDnaInput {
  sortedInputSupported: boolean;
  sortedInputQuote?: string | null;
  factVerification: FactVerificationMap;
  predictionVerification: PredictionVerification | null;
  misconceptions: DetectedMisconception[];
  geminiNextStepText: string | null;
  geminiSummaryNote: string | null;
  understandingLabel: UnderstandingLabel;
}

/**
 * Choose next step by unresolved gap priority: M2 -> M3 -> M4 -> M1 -> NONE.
 */
export function selectNextStepId(
  misconceptions: DetectedMisconception[],
  facts: FactVerificationMap,
  prediction: PredictionVerification | null,
): NextStepId {
  const unresolvedIds = new Set(
    misconceptions.filter((m) => !m.resolved).map((m) => m.id),
  );

  if (
    unresolvedIds.has('M2') ||
    facts.mid_sequence === 'verified_incorrect' ||
    (facts.mid_sequence !== 'verified_correct' &&
      (prediction?.firstMidIndex === 'not_correct' ||
        prediction?.firstMidValue === 'not_correct'))
  ) {
    return 'M2';
  }

  if (
    unresolvedIds.has('M3') ||
    facts.boundary_updates === 'verified_incorrect' ||
    (facts.boundary_updates !== 'verified_correct' &&
      prediction?.nextAction === 'not_correct')
  ) {
    return 'M3';
  }

  if (
    unresolvedIds.has('M4') ||
    facts.final_index === 'verified_incorrect' ||
    facts.inspected_count === 'verified_incorrect'
  ) {
    return 'M4';
  }

  if (unresolvedIds.has('M1')) {
    return 'M1';
  }

  const anyNotEstablished = Object.values(facts).some(
    (status) => status !== 'verified_correct',
  );
  if (anyNotEstablished) {
    if (facts.mid_sequence !== 'verified_correct') return 'M2';
    if (facts.boundary_updates !== 'verified_correct') return 'M3';
    if (
      facts.final_index !== 'verified_correct' ||
      facts.inspected_count !== 'verified_correct'
    ) {
      return 'M4';
    }
  }

  return 'NONE';
}

/**
 * Build evidence-only Learning DNA strictly from quote-backed and validator-backed facts.
 */
export function buildLearningDna(input: BuildDnaInput): {
  dna: LearningDNA;
  evidenceNote: string;
} {
  const understands: string[] = [];
  if (input.sortedInputSupported) {
    understands.push(
      input.sortedInputQuote
        ? `Explained why sorted input is required ("${input.sortedInputQuote}").`
        : 'Explained why sorted input is required.',
    );
  }

  const demonstrated: string[] = [];
  const factEntries = Object.entries(input.factVerification) as Array<
    [keyof FactVerificationMap, FactVerificationMap[keyof FactVerificationMap]]
  >;
  for (const [key, status] of factEntries) {
    if (status === 'verified_correct') {
      demonstrated.push(`Verified ${FACT_LABELS[key].toLowerCase()}.`);
    }
  }
  if (input.predictionVerification) {
    if (input.predictionVerification.firstMidIndex === 'verified_correct') {
      demonstrated.push('Predicted first middle index accurately.');
    }
    if (input.predictionVerification.firstMidValue === 'verified_correct') {
      demonstrated.push('Predicted first middle value accurately.');
    }
    if (input.predictionVerification.nextAction === 'verified_correct') {
      demonstrated.push('Predicted first search direction accurately.');
    }
  }

  const needsImprovementSet = new Set<string>();
  for (const misconception of input.misconceptions) {
    if (misconception.resolved) {
      demonstrated.push(
        `${misconception.id}: ${MISCONCEPTION_NAMES[misconception.id]} — corrected after a hint.`,
      );
    } else {
      needsImprovementSet.add(
        `${misconception.id}: ${MISCONCEPTION_NAMES[misconception.id]}`,
      );
    }
  }
  for (const [key, status] of factEntries) {
    if (status === 'verified_incorrect') {
      needsImprovementSet.add(`Incorrect ${FACT_LABELS[key].toLowerCase()}.`);
    }
  }
  if (input.predictionVerification) {
    if (
      input.predictionVerification.firstMidIndex === 'not_correct' &&
      input.factVerification.mid_sequence !== 'verified_correct'
    ) {
      needsImprovementSet.add('First middle index prediction was not correct.');
    }
    if (
      input.predictionVerification.firstMidValue === 'not_correct' &&
      input.factVerification.mid_sequence !== 'verified_correct'
    ) {
      needsImprovementSet.add('First middle value prediction was not correct.');
    }
    if (
      input.predictionVerification.nextAction === 'not_correct' &&
      input.factVerification.boundary_updates !== 'verified_correct'
    ) {
      needsImprovementSet.add('First search direction prediction was not correct.');
    }
  }

  const nextStepId = selectNextStepId(
    input.misconceptions,
    input.factVerification,
    input.predictionVerification,
  );

  const nextStep =
    input.geminiNextStepText && input.geminiNextStepText.trim().length > 0
      ? input.geminiNextStepText.trim()
      : DEFAULT_NEXT_STEPS[nextStepId];

  const evidenceNote =
    input.geminiSummaryNote && input.geminiSummaryNote.trim().length > 0
      ? input.geminiSummaryNote.trim()
      : buildDeterministicEvidenceNote(
          input.understandingLabel,
          demonstrated.length,
          needsImprovementSet.size,
        );

  return {
    dna: {
      understands,
      demonstrated,
      needsImprovement: Array.from(needsImprovementSet),
      nextStepId,
      nextStep,
    },
    evidenceNote,
  };
}

function buildDeterministicEvidenceNote(
  label: UnderstandingLabel,
  demonstratedCount: number,
  gapCount: number,
): string {
  if (label === 'Demonstrated Understanding') {
    return 'All required binary search trace facts were independently verified without hints.';
  }
  if (label === 'Developing') {
    return 'All required binary search trace facts were verified after guided Socratic support.';
  }
  if (demonstratedCount > 0 && gapCount > 0) {
    return 'Some search steps were verified, and the reference trace clarifies the remaining gaps.';
  }
  if (demonstratedCount > 0) {
    return 'Partial trace steps were verified; review the full reference trace for the remaining steps.';
  }
  return 'The reference trace is shown so you can walk through each binary search step from the start.';
}
