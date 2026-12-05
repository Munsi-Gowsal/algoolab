import type { VercelRequest, VercelResponse } from '@vercel/node';
import type {
  HistoryMessage,
  TutorResponse,
  TutorView,
} from '../shared/types.js';
import {
  MAX_BODY_BYTES,
  MAX_TURNS,
  SHOW_SOLUTION_HISTORY_TEXT,
  createInitialFactVerification,
} from '../shared/constants.js';
import { TutorRequestSchema } from './_lib/schema.js';
import {
  canonicalizeHistory,
  canonicalizeHistoryEntry,
  canonicalizePrediction,
  canonicalizeText,
  computeHistoryHash,
  createInitialSessionPayload,
  getSessionSecret,
  signToken,
  verifyToken,
} from './_lib/token.js';
import {
  computeAllowedContext,
  decidePostGeminiTransition,
  evaluatePreGeminiGates,
} from './_lib/stateMachine.js';
import {
  AI_REQUEST_DEADLINE_MS,
  GeminiTutorModel,
  GeminiUnavailableError,
  type TutorModel,
  runValidatedGeminiTurn,
} from './_lib/gemini.js';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const ipBuckets = new Map<string, number[]>();

export function checkRateLimit(
  ip: string,
  nowMs: number = Date.now(),
): boolean {
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const timestamps = (ipBuckets.get(ip) ?? []).filter((t) => t > cutoff);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(nowMs);
  ipBuckets.set(ip, timestamps);

  if (ipBuckets.size > 500) {
    for (const [key, list] of ipBuckets.entries()) {
      const fresh = list.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        ipBuckets.delete(key);
      } else {
        ipBuckets.set(key, fresh);
      }
    }
  }

  return true;
}

export function resetRateLimiterForTests(): void {
  ipBuckets.clear();
}

const WELCOME_MESSAGE =
  'Explain step by step how Binary Search finds 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. You can also add an optional first-step prediction below.';

const STATIC_SHOW_SOLUTION_NOTICE =
  'Solution shown from the built-in reference; AI feedback unavailable';

function buildInitialView(): TutorView {
  return {
    tutorMessage: WELCOME_MESSAGE,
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
}

export interface HandleTutorDeps {
  model?: TutorModel;
  secret?: string;
  clientIp?: string;
  nowSeconds?: number;
  nowMs?: number;
  nowFn?: () => number;
}

export interface HandleTutorResult {
  status: number;
  body: TutorResponse;
}

export async function handleTutorRequest(
  rawBody: unknown,
  deps: HandleTutorDeps = {},
): Promise<HandleTutorResult> {
  const nowFn = deps.nowFn ?? Date.now;
  const requestStartMs = deps.nowMs ?? nowFn();
  const deadlineMs = requestStartMs + AI_REQUEST_DEADLINE_MS;
  const clientIp = deps.clientIp ?? 'unknown';
  if (!checkRateLimit(clientIp, requestStartMs)) {
    return {
      status: 429,
      body: {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
      },
    };
  }

  let bodyBytes = 0;
  try {
    bodyBytes = Buffer.byteLength(JSON.stringify(rawBody ?? {}), 'utf8');
  } catch {
    return {
      status: 400,
      body: {
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'Invalid JSON request payload.',
      },
    };
  }
  if (bodyBytes > MAX_BODY_BYTES) {
    return {
      status: 413,
      body: {
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'Request payload exceeds 16 KB limit.',
      },
    };
  }

  const parsed = TutorRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        ok: false,
        code: 'INVALID_REQUEST',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      },
    };
  }

  const reqData = parsed.data;
  const secret = deps.secret ?? getSessionSecret();

  if (reqData.action === 'start') {
    const initialPayload = createInitialSessionPayload(deps.nowSeconds);
    const token = signToken(initialPayload, secret);
    return {
      status: 200,
      body: {
        ok: true,
        token,
        view: buildInitialView(),
        history: [],
      },
    };
  }

  // Gate 1: Verify signed token + history hash integrity.
  const tokenResult = verifyToken(reqData.token ?? '', secret, deps.nowSeconds);
  if (!tokenResult.ok) {
    return {
      status: 401,
      body: {
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'Invalid or expired session token. Please start a new run.',
      },
    };
  }

  const payload = tokenResult.payload;
  const history: HistoryMessage[] = canonicalizeHistory(reqData.history ?? []);
  const expectedHistoryHash = computeHistoryHash(history);
  if (expectedHistoryHash !== payload.history_hash) {
    return {
      status: 400,
      body: {
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'Conversation history integrity check failed.',
      },
    };
  }

  // Gate 2: Reject submissions on completed runs or after Turn 3 before Gemini.
  if (payload.run_status !== 'ACTIVE' || payload.turn_count >= MAX_TURNS) {
    return {
      status: 409,
      body: {
        ok: false,
        code: 'RUN_COMPLETED',
        message: 'This run has already ended. Start a new run to try again.',
      },
    };
  }

  const canonicalMessage = canonicalizeText(reqData.message ?? '');
  const normalizedPred = canonicalizePrediction(reqData.prediction);

  // Gates 3, 4, 5, 6: Show Solution, empty submit, injection regex, plain solution phrase.
  const preGate = evaluatePreGeminiGates(
    payload,
    reqData.action,
    canonicalMessage,
    normalizedPred ?? undefined,
    STATIC_SHOW_SOLUTION_NOTICE,
  );

  if (preGate.handled && preGate.nextPayload && preGate.view) {
    const nextTurn = preGate.nextPayload.turn_count;
    const learnerEntryText =
      reqData.action === 'show_solution'
        ? SHOW_SOLUTION_HISTORY_TEXT
        : canonicalMessage;
    const updatedHistory: HistoryMessage[] = [
      ...history,
      canonicalizeHistoryEntry({
        role: 'learner',
        turn: nextTurn,
        text: learnerEntryText,
        prediction: normalizedPred,
      }),
      canonicalizeHistoryEntry({
        role: 'tutor',
        turn: nextTurn,
        text: preGate.view.tutorMessage,
        prediction: null,
      }),
    ];
    const finalizedPayload = {
      ...preGate.nextPayload,
      history_hash: computeHistoryHash(updatedHistory),
    };
    const nextToken = signToken(finalizedPayload, secret);
    return {
      status: 200,
      body: {
        ok: true,
        token: nextToken,
        view: preGate.view,
        history: updatedHistory,
      },
    };
  }

  // Call Gemini (or injected mock) with 25s deadline, schema repair, and leak filter retries.
  const allowed = computeAllowedContext(payload);
  const model = deps.model ?? new GeminiTutorModel();

  try {
    const geminiOutput = await runValidatedGeminiTurn({
      model,
      allowed,
      history,
      currentMessage: canonicalMessage,
      prediction: normalizedPred ?? undefined,
      deadlineMs,
      nowFn,
    });

    const learnerHistoryText = history
      .filter((h) => h.role === 'learner')
      .map((h) => h.text);
    const allLearnerText = [...learnerHistoryText, canonicalMessage]
      .filter(Boolean)
      .join('\n');

    const { nextPayload, view } = decidePostGeminiTransition({
      payload,
      allowed,
      gemini: geminiOutput,
      allLearnerText,
      currentLearnerText: canonicalMessage,
      prediction: normalizedPred ?? undefined,
    });

    const updatedHistory: HistoryMessage[] = [
      ...history,
      canonicalizeHistoryEntry({
        role: 'learner',
        turn: nextPayload.turn_count,
        text: canonicalMessage,
        prediction: normalizedPred,
      }),
      canonicalizeHistoryEntry({
        role: 'tutor',
        turn: nextPayload.turn_count,
        text: view.tutorMessage,
        prediction: null,
      }),
    ];

    const finalizedPayload = {
      ...nextPayload,
      history_hash: computeHistoryHash(updatedHistory),
    };
    const nextToken = signToken(finalizedPayload, secret);

    return {
      status: 200,
      body: {
        ok: true,
        token: nextToken,
        view,
        history: updatedHistory,
      },
    };
  } catch (err) {
    if (err instanceof GeminiUnavailableError) {
      return {
        status: 503,
        body: {
          ok: false,
          code: 'AI_UNAVAILABLE',
          message: 'AI tutor temporarily unavailable. Please try again.',
        },
      };
    }
    return {
      status: 503,
      body: {
        ok: false,
        code: 'AI_UNAVAILABLE',
        message: 'AI tutor temporarily unavailable. Please try again.',
      },
    };
  }
}

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.status(405).json({
      ok: false,
      code: 'INVALID_REQUEST',
      message: 'Method not allowed. Use POST.',
    });
    return;
  }

  const contentLength = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    res.status(413).json({
      ok: false,
      code: 'INVALID_REQUEST',
      message: 'Request payload exceeds 16 KB limit.',
    });
    return;
  }

  const result = await handleTutorRequest(req.body, {
    clientIp: getClientIp(req),
  });

  res.status(result.status).json(result.body);
}
