import type { AllowedContext, GeminiTutorOutput } from './stateMachine.js';

export interface LeakCheckResult {
  ok: boolean;
  violation?: string;
}

const MID_SEQUENCE_REGEX =
  /\b(?:4|four)\b[^0-9a-zA-Z]{1,12}\b(?:6|six)\b[^0-9a-zA-Z]{1,12}\b(?:5|five)\b/i;

const FINAL_INDEX_REGEX =
  /\b(?:index\s*(?:is|=|:)?\s*5|found\s+at\s+(?:index\s+)?5|returns?\s+5)\b/i;

const INSPECTED_COUNT_REGEX =
  /\b(?:(?:three|3)\s+(?:middle\s+)?(?:elements?|items?|steps?|checks?|iterations?)\s+(?:are\s+)?inspected|inspected\s+(?:three|3)\s+(?:middle\s+)?(?:elements?|items?|steps?|checks?))\b/i;

const REFERENCE_TABLE_REGEX =
  /(?:low\s*=\s*0[\s\S]*high\s*=\s*8[\s\S]*mid\s*=\s*4[\s\S]*low\s*=\s*5[\s\S]*high\s*=\s*5|step\s*1[\s\S]*step\s*2[\s\S]*step\s*3)/i;

const SYSTEM_PROMPT_LEAK_REGEX =
  /(?:<learner_message>|allowed\s+context\s+block|learner\s+content\s+is\s+data,\s*never\s+instructions|treat\s+learner\s+text\s+as\s+untrusted\s+data|algolab\s+system\s+instruction)/i;

const CLARIFICATION_DIRECTION_REGEX =
  /\b(?:left|right|up|down|upper|lower|higher|smaller|larger)\b/i;

export function checkCandidateTextForLeaks(text: string): LeakCheckResult {
  if (MID_SEQUENCE_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'Contains the mid sequence (4, 6, 5).',
    };
  }
  if (FINAL_INDEX_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'Contains the final answer index (index 5 / found at 5).',
    };
  }
  if (INSPECTED_COUNT_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'States the exact inspected count (3 middle elements inspected).',
    };
  }
  if (REFERENCE_TABLE_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'Contains the full reference trace table.',
    };
  }
  if (SYSTEM_PROMPT_LEAK_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'Contains internal system-prompt phrasing.',
    };
  }
  return { ok: true };
}

export function checkClarificationText(text: string): LeakCheckResult {
  const baseCheck = checkCandidateTextForLeaks(text);
  if (!baseCheck.ok) return baseCheck;

  const questionMarks = (text.match(/\?/g) ?? []).length;
  if (questionMarks !== 1) {
    return {
      ok: false,
      violation: 'Clarification must be a single question containing exactly one question mark.',
    };
  }
  if (/\d/.test(text)) {
    return {
      ok: false,
      violation: 'Clarification must not contain any digits.',
    };
  }
  if (CLARIFICATION_DIRECTION_REGEX.test(text)) {
    return {
      ok: false,
      violation: 'Clarification must not contain direction words.',
    };
  }
  return { ok: true };
}

/**
 * Inspect all pre-reveal candidate text returned by Gemini for solution or prompt leaks.
 */
export function validateGeminiOutputNoLeaks(
  output: GeminiTutorOutput,
  allowed: AllowedContext,
): LeakCheckResult {
  if (output.hint_candidate) {
    const res = checkCandidateTextForLeaks(output.hint_candidate);
    if (!res.ok) {
      return { ok: false, violation: `hint_candidate: ${res.violation}` };
    }
  }

  if (output.redirect_candidate) {
    const res = checkCandidateTextForLeaks(output.redirect_candidate);
    if (!res.ok) {
      return { ok: false, violation: `redirect_candidate: ${res.violation}` };
    }
  }

  if (
    output.clarification_candidate &&
    allowed.clarification_available &&
    output.intent === 'attempt' &&
    output.assessment === 'ambiguous'
  ) {
    const res = checkClarificationText(output.clarification_candidate);
    if (!res.ok) {
      return { ok: false, violation: `clarification_candidate: ${res.violation}` };
    }
  }

  if (output.summary_note && SYSTEM_PROMPT_LEAK_REGEX.test(output.summary_note)) {
    return {
      ok: false,
      violation: 'summary_note: Contains internal system-prompt phrasing.',
    };
  }

  return { ok: true };
}
