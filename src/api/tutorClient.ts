import type { TutorRequest, TutorResponse } from '../../shared/types.js';

const AI_UNAVAILABLE_RESPONSE: TutorResponse = {
  ok: false,
  code: 'AI_UNAVAILABLE',
  message: 'AI tutor temporarily unavailable. Please try again.',
};

export async function postTutorRequest(
  payload: TutorRequest,
): Promise<TutorResponse> {
  try {
    const response = await fetch('/api/tutor', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35_000),
    });

    const data = await response.json().catch(() => null);
    if (
      data &&
      typeof data === 'object' &&
      'ok' in data &&
      typeof (data as { ok: unknown }).ok === 'boolean'
    ) {
      return data as TutorResponse;
    }

    return AI_UNAVAILABLE_RESPONSE;
  } catch {
    return AI_UNAVAILABLE_RESPONSE;
  }
}
