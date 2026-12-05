import { describe, expect, it } from 'vitest';
import {
  areAllOfficialFactsVerified,
  detectM2Error,
  detectM3Error,
  detectM4Error,
  extractGroundedIntegers,
  groundExtractedTrace,
  traceBinarySearch,
  verifyPrediction,
  verifyTrace,
} from '../api/_lib/validator.js';
import { PRACTICE_ARRAY, PRACTICE_TARGET } from '../shared/constants.js';

describe('traceBinarySearch', () => {
  it('traces the official practice array [3,8,12,17,23,31,38,42,56] for target 31', () => {
    const trace = traceBinarySearch(PRACTICE_ARRAY, PRACTICE_TARGET);
    expect(trace.finalIndex).toBe(5);
    expect(trace.mids).toEqual([4, 6, 5]);
    expect(trace.inspectedCount).toBe(3);
    expect(trace.updates).toEqual([
      { variable: 'low', value: 5 },
      { variable: 'high', value: 5 },
    ]);
  });

  it('finds target at first index in [2,5,9,14,18,21,27] for target 2', () => {
    const trace = traceBinarySearch([2, 5, 9, 14, 18, 21, 27], 2);
    expect(trace.finalIndex).toBe(0);
  });

  it('finds target at last index in [2,5,9,14,18,21,27] for target 27', () => {
    const trace = traceBinarySearch([2, 5, 9, 14, 18, 21, 27], 27);
    expect(trace.finalIndex).toBe(6);
  });

  it('returns -1 for absent target in [1,4,7,10,13] for target 6', () => {
    const trace = traceBinarySearch([1, 4, 7, 10, 13], 6);
    expect(trace.finalIndex).toBe(-1);
  });

  it('handles empty array [] for target 9', () => {
    const trace = traceBinarySearch([], 9);
    expect(trace.finalIndex).toBe(-1);
    expect(trace.initialHigh).toBe(-1);
    expect(trace.inspectedCount).toBe(0);
    expect(trace.steps).toEqual([]);
  });

  it('handles single-element array [8] for target 8', () => {
    const trace = traceBinarySearch([8], 8);
    expect(trace.finalIndex).toBe(0);
    expect(trace.inspectedCount).toBe(1);
  });
});

describe('verifyTrace and grounding', () => {
  const canonical = traceBinarySearch(PRACTICE_ARRAY, PRACTICE_TARGET);

  it('marks all facts verified_correct for a complete matching trace', () => {
    const facts = verifyTrace(
      {
        initial_low: 0,
        initial_high: 8,
        mids: [4, 6, 5],
        updates: [
          { variable: 'low', value: 5 },
          { variable: 'high', value: 5 },
        ],
        final_index: 5,
        inspected_count: 3,
      },
      canonical,
    );
    expect(areAllOfficialFactsVerified(facts)).toBe(true);
  });

  it('treats missing facts and partial prefixes as not_established rather than incorrect', () => {
    const facts = verifyTrace(
      {
        initial_low: 0,
        initial_high: null,
        mids: [4],
        updates: [{ variable: 'low', value: 5 }],
        final_index: null,
        inspected_count: null,
      },
      canonical,
    );
    expect(facts.initial_low).toBe('verified_correct');
    expect(facts.initial_high).toBe('not_established');
    expect(facts.mid_sequence).toBe('not_established');
    expect(facts.boundary_updates).toBe('not_established');
    expect(facts.final_index).toBe('not_established');
    expect(facts.inspected_count).toBe('not_established');
  });

  it('grounds extracted integers in learner text (digits and words one..nine)', () => {
    const nums = extractGroundedIntegers(
      'Start low 0, high 8, mid 4, then three elements inspected.',
    );
    expect(nums.has(0)).toBe(true);
    expect(nums.has(8)).toBe(true);
    expect(nums.has(4)).toBe(true);
    expect(nums.has(3)).toBe(true);
    expect(nums.has(5)).toBe(false);

    const grounded = groundExtractedTrace(
      {
        initial_low: 0,
        initial_high: 8,
        mids: [4, 6, 5],
        updates: [{ variable: 'low', value: 5 }],
        final_index: 5,
        inspected_count: 3,
      },
      'Start low 0, high 8, mid 4, then three elements inspected.',
    );
    expect(grounded.mids).toEqual([4]);
    expect(grounded.final_index).toBeNull();
    expect(grounded.updates).toBeNull();
    expect(grounded.inspected_count).toBe(3);
  });
});

describe('verifyPrediction and M2/M3/M4 detectors', () => {
  const canonical = traceBinarySearch(PRACTICE_ARRAY, PRACTICE_TARGET);

  it('verifies correct prediction values', () => {
    const res = verifyPrediction(
      { firstMidIndex: 4, firstMidValue: 23, nextAction: 'right' },
      canonical,
    );
    expect(res).toEqual({
      firstMidIndex: 'verified_correct',
      firstMidValue: 'verified_correct',
      nextAction: 'verified_correct',
    });
  });

  it('verifies wrong prediction values and treats not_sure as not_checked', () => {
    const res = verifyPrediction(
      { firstMidIndex: 3, firstMidValue: 17, nextAction: 'left' },
      canonical,
    );
    expect(res).toEqual({
      firstMidIndex: 'not_correct',
      firstMidValue: 'not_correct',
      nextAction: 'not_correct',
    });

    const unsure = verifyPrediction(
      { firstMidIndex: null, firstMidValue: null, nextAction: 'not_sure' },
      canonical,
    );
    expect(unsure?.nextAction).toBe('not_checked');
  });

  it('detects M2 mid calculation error', () => {
    const facts = verifyTrace(
      {
        initial_low: 0,
        initial_high: 8,
        mids: [5],
        updates: null,
        final_index: null,
        inspected_count: null,
      },
      canonical,
    );
    expect(detectM2Error(facts, null)).toBe(true);
  });

  it('detects M3 boundary update/direction error', () => {
    const facts = verifyTrace(
      {
        initial_low: 0,
        initial_high: 8,
        mids: [4],
        updates: [{ variable: 'high', value: 4 }],
        final_index: null,
        inspected_count: null,
      },
      canonical,
    );
    expect(detectM3Error(facts, null, null, canonical)).toBe(true);
  });

  it('detects M4 stopping condition error including the low == high trap', () => {
    const facts = verifyTrace(
      {
        initial_low: 0,
        initial_high: 8,
        mids: [4, 6],
        updates: null,
        final_index: -1,
        inspected_count: 2,
      },
      canonical,
    );
    expect(detectM4Error(facts, null, '')).toBe(true);

    const neutralFacts = verifyTrace(
      {
        initial_low: null,
        initial_high: null,
        mids: null,
        updates: null,
        final_index: null,
        inspected_count: null,
      },
      canonical,
    );
    expect(
      detectM4Error(
        neutralFacts,
        {
          sorted_input_reason: false,
          sorted_input_quote: null,
          first_direction: null,
          stop_rule_claim: 'stop when low == high',
        },
        'You stop when low == high.',
      ),
    ).toBe(true);
  });
});
