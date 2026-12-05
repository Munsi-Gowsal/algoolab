import crypto from 'node:crypto';
import type {
  AssistanceLevel,
  CompletionReason,
  FactVerificationMap,
  HistoryMessage,
  MisconceptionId,
  PredictionInput,
  PredictionVerification,
  RunStatus,
} from '../../shared/types.js';
import {
  TOKEN_TTL_SECONDS,
  createInitialFactVerification,
} from '../../shared/constants.js';

export interface TokenEvidence {
  facts: FactVerificationMap;
  misconceptions: MisconceptionId[];
  prediction: PredictionVerification | null;
  sorted_input_supported: boolean;
}

export interface SessionTokenPayload {
  v: 1;
  run_id: string;
  iat: number;
  exp: number;
  turn_count: number;
  hints_given: number;
  clarification_used: boolean;
  run_status: RunStatus;
  completion_reason: CompletionReason | null;
  assistance_received: AssistanceLevel[];
  history_hash: string;
  evidence: TokenEvidence;
}

const DEV_FALLBACK_SECRET = 'algolab-dev-only-secret-do-not-use-in-prod-32bytes';

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET environment variable must be set (min 16 chars).');
  }
  return DEV_FALLBACK_SECRET;
}

/**
 * Canonicalize text per PRD v2.1 §21.5: Unicode NFC, CRLF -> LF, trimmed.
 */
export function canonicalizeText(text: string): string {
  return text.normalize('NFC').replace(/\r\n?/g, '\n').trim();
}

export function canonicalizePrediction(
  prediction: PredictionInput | null | undefined,
): PredictionInput | null {
  if (!prediction) return null;
  const firstMidIndex = prediction.firstMidIndex ?? null;
  const firstMidValue = prediction.firstMidValue ?? null;
  const nextAction = prediction.nextAction ?? null;
  if (firstMidIndex === null && firstMidValue === null && nextAction === null) {
    return null;
  }
  return {
    firstMidIndex,
    firstMidValue,
    nextAction,
  };
}

export function canonicalizeHistoryEntry(entry: HistoryMessage): HistoryMessage {
  return {
    role: entry.role,
    turn: entry.turn ?? 0,
    text: canonicalizeText(entry.text),
    prediction: canonicalizePrediction(entry.prediction),
  };
}

export function canonicalizeHistory(history: HistoryMessage[]): HistoryMessage[] {
  return history.map(canonicalizeHistoryEntry);
}

/**
 * Compute a SHA-256 chain over the canonical conversation history.
 * Fixed key order: { role, turn, text, prediction }.
 */
export function computeHistoryHash(history: HistoryMessage[]): string {
  let chain = crypto
    .createHash('sha256')
    .update('algolab:history:v1')
    .digest('hex');

  for (const rawEntry of history) {
    const entry = canonicalizeHistoryEntry(rawEntry);
    const canonicalEntry = JSON.stringify({
      role: entry.role,
      turn: entry.turn,
      text: entry.text,
      prediction: entry.prediction,
    });
    chain = crypto
      .createHash('sha256')
      .update(`${chain}|${canonicalEntry}`)
      .digest('hex');
  }

  return chain;
}

function signHmac(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
}

export function signToken(
  payload: SessionTokenPayload,
  secret: string = getSessionSecret(),
): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const signature = signHmac(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export type VerifyTokenResult =
  | { ok: true; payload: SessionTokenPayload }
  | { ok: false; reason: string };

export function verifyToken(
  token: string,
  secret: string = getSessionSecret(),
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifyTokenResult {
  if (!token || typeof token !== 'string') {
    return { ok: false, reason: 'Missing token' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, reason: 'Malformed token format' };
  }
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return { ok: false, reason: 'Empty token segments' };
  }

  const expectedSig = signHmac(encodedPayload, secret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return { ok: false, reason: 'Invalid token signature' };
  }

  try {
    const json = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed = JSON.parse(json) as SessionTokenPayload;
    if (
      parsed.v !== 1 ||
      typeof parsed.run_id !== 'string' ||
      parsed.run_id.length < 8 ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.turn_count !== 'number' ||
      typeof parsed.hints_given !== 'number' ||
      typeof parsed.clarification_used !== 'boolean' ||
      (parsed.run_status !== 'ACTIVE' && parsed.run_status !== 'COMPLETED') ||
      typeof parsed.history_hash !== 'string' ||
      !Array.isArray(parsed.assistance_received) ||
      !parsed.evidence ||
      typeof parsed.evidence !== 'object' ||
      !parsed.evidence.facts ||
      !Array.isArray(parsed.evidence.misconceptions) ||
      typeof parsed.evidence.sorted_input_supported !== 'boolean'
    ) {
      return { ok: false, reason: 'Invalid token payload structure' };
    }
    if (nowSeconds > parsed.exp) {
      return { ok: false, reason: 'Token expired' };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, reason: 'Unparseable token payload' };
  }
}

export function createInitialSessionPayload(
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SessionTokenPayload {
  return {
    v: 1,
    run_id: crypto.randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + TOKEN_TTL_SECONDS,
    turn_count: 0,
    hints_given: 0,
    clarification_used: false,
    run_status: 'ACTIVE',
    completion_reason: null,
    assistance_received: ['NONE'],
    history_hash: computeHistoryHash([]),
    evidence: {
      facts: createInitialFactVerification(),
      misconceptions: [],
      prediction: null,
      sorted_input_supported: false,
    },
  };
}
