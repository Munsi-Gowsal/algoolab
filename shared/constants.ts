import type { FactKey, FactVerificationMap, MisconceptionId } from './types.js';

export const PRACTICE_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;
export const PRACTICE_TARGET = 31;

export const MAX_TURNS = 3;
export const MAX_BODY_BYTES = 16 * 1024;
export const MAX_MESSAGE_LENGTH = 1500;
export const TOKEN_TTL_SECONDS = 2 * 60 * 60;
export const SHOW_SOLUTION_HISTORY_TEXT = '[Requested Solution]';

export const MISCONCEPTION_NAMES: Record<MisconceptionId, string> = {
  M1: 'Sorted-input requirement',
  M2: 'Middle-index calculation',
  M3: 'Boundary update or direction',
  M4: 'Stopping condition',
};

export const FACT_LABELS: Record<FactKey, string> = {
  initial_low: 'Initial low bound',
  initial_high: 'Initial high bound',
  mid_sequence: 'Middle index sequence',
  boundary_updates: 'Low / high updates',
  final_index: 'Final returned index',
  inspected_count: 'Middle elements inspected',
};

export function createInitialFactVerification(): FactVerificationMap {
  return {
    initial_low: 'not_established',
    initial_high: 'not_established',
    mid_sequence: 'not_established',
    boundary_updates: 'not_established',
    final_index: 'not_established',
    inspected_count: 'not_established',
  };
}

/**
 * Public Binary Search Concept Card (no practice-problem solution data).
 */
export const CONCEPT_CARD = {
  title: 'Binary Search Concept Card',
  prerequisite: 'Input array must be sorted in ascending order.',
  algorithmRules: [
    'Initialize search bounds: low = 0 and high = arr.length - 1.',
    'Continue while low <= high (including when low == high).',
    'Compute the middle index with integer floor division: mid = Math.floor((low + high) / 2).',
    'Compare arr[mid] with target: if equal, stop and return mid.',
    'If arr[mid] < target, discard the left half through mid by setting low = mid + 1.',
    'If arr[mid] > target, discard the right half through mid by setting high = mid - 1.',
    'If the loop ends with low > high, the target is absent and you return -1.',
  ],
  complexity: {
    time: 'O(log n) worst/average case, O(1) best case',
    space: 'O(1) iterative',
  },
  absentExtension:
    'When a target is not in the array, the search continues until low > high and returns -1.',
} as const;
