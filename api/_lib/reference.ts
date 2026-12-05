import type { RevealedSolution, SolutionStepView } from '../../shared/types.js';
import { PRACTICE_ARRAY, PRACTICE_TARGET } from '../../shared/constants.js';
import { traceBinarySearch } from './validator.js';

export const REFERENCE_TRACE = traceBinarySearch(PRACTICE_ARRAY, PRACTICE_TARGET);

export const STATIC_REFERENCE_STEPS: SolutionStepView[] = [
  {
    step: 1,
    low: 0,
    high: 8,
    mid: 4,
    value: 23,
    decision: '23 < 31, eliminate left half and set low = 5',
  },
  {
    step: 2,
    low: 5,
    high: 8,
    mid: 6,
    value: 38,
    decision: '38 > 31, eliminate right half and set high = 5',
  },
  {
    step: 3,
    low: 5,
    high: 5,
    mid: 5,
    value: 31,
    decision: 'Target found at index 5 (low == high was still inspected)',
  },
];

export const STATIC_SOLUTION_TEXT =
  'Reference Binary Search trace for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]: ' +
  'Start with low = 0 and high = 8. ' +
  'Step 1: mid = floor((0 + 8) / 2) = 4, value 23 < 31, so update low = 5. ' +
  'Step 2: mid = floor((5 + 8) / 2) = 6, value 38 > 31, so update high = 5. ' +
  'Step 3: low == high == 5 is still inspected because the loop runs while low <= high; ' +
  'mid = 5, value 31 == 31, so target is found at index 5 after inspecting 3 middle elements.';

export function buildStaticRevealedSolution(fallbackNotice?: string): RevealedSolution {
  return {
    summary: STATIC_SOLUTION_TEXT,
    steps: STATIC_REFERENCE_STEPS,
    finalIndex: REFERENCE_TRACE.finalIndex,
    inspectedCount: REFERENCE_TRACE.inspectedCount,
    ...(fallbackNotice ? { fallbackNotice } : {}),
  };
}
