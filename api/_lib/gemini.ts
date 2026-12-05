import { ZodError } from 'zod';
import { GeminiOutputSchema, GEMINI_RESPONSE_SCHEMA } from './schema.js';
import { buildSystemInstruction, buildUserPrompt } from './prompt.js';
import { validateGeminiOutputNoLeaks } from './leakFilter.js';
import type { AllowedContext, GeminiTutorOutput } from './stateMachine.js';
import type { HistoryMessage, PredictionInput } from '../../shared/types.js';

export const AI_REQUEST_DEADLINE_MS = 25_000;
export const DEFAULT_CALL_CAP_MS = 8_000;
export const PRIMARY_RETRY_WAIT_MS = 400;
export const MIN_REMAINING_FOR_PRIMARY_RETRY_MS = 10_000;
export const MIN_REMAINING_FOR_FALLBACK_OR_REPAIR_MS = 6_000;

export class GeminiUnavailableError extends Error {
  constructor(message = 'AI tutor temporarily unavailable. Please try again.') {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

export interface TutorModelRequest {
  systemInstruction: string;
  userPrompt: string;
  deadlineMs?: number;
}

export interface TutorModel {
  generate(request: TutorModelRequest): Promise<unknown>;
}

export interface GeminiClientOptions {
  apiKey?: string;
  primaryModel?: string;
  fallbackModel?: string;
  timeoutMs?: number;
  retryWaitMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  nowFn?: () => number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 503 || status >= 500;
}

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class GeminiTutorModel implements TutorModel {
  private readonly apiKey: string;
  private readonly primaryModel: string;
  private readonly fallbackModel: string;
  private readonly timeoutMs: number;
  private readonly retryWaitMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly nowFn: () => number;

  constructor(options: GeminiClientOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? '';
    this.primaryModel =
      options.primaryModel ?? process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
    this.fallbackModel =
      options.fallbackModel ??
      process.env.GEMINI_FALLBACK_MODEL ??
      'gemini-2.5-flash-lite';
    this.timeoutMs = options.timeoutMs ?? DEFAULT_CALL_CAP_MS;
    this.retryWaitMs = options.retryWaitMs ?? PRIMARY_RETRY_WAIT_MS;
    this.fetchFn = options.fetchFn ?? fetch;
    this.sleepFn = options.sleepFn ?? defaultSleep;
    this.nowFn = options.nowFn ?? Date.now;
  }

  private async callModel(
    modelName: string,
    request: TutorModelRequest,
    callTimeoutMs: number,
  ): Promise<unknown> {
    if (!this.apiKey) {
      throw new GeminiUnavailableError('GEMINI_API_KEY is not configured.');
    }
    if (callTimeoutMs <= 0) {
      throw new GeminiUnavailableError('AI request deadline exceeded.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), callTimeoutMs);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelName,
      )}:generateContent`;

      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: request.systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: request.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
      });

      if (!response.ok) {
        throw new HttpStatusError(
          response.status,
          `Gemini API error: HTTP ${response.status}`,
        );
      }

      const json = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Empty response text from Gemini.');
      }

      return JSON.parse(rawText) as unknown;
    } finally {
      clearTimeout(timer);
    }
  }

  private isRetryableError(err: unknown): boolean {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.includes('aborted'));
    const isRetryableHttp =
      err instanceof HttpStatusError && isRetryableStatus(err.status);

    if (err instanceof HttpStatusError && !isRetryableHttp) {
      return false;
    }
    if (err instanceof SyntaxError) {
      return false;
    }
    return isAbort || isRetryableHttp || err instanceof TypeError;
  }

  async generate(request: TutorModelRequest): Promise<unknown> {
    const deadlineMs = request.deadlineMs ?? this.nowFn() + AI_REQUEST_DEADLINE_MS;
    const remaining = () => deadlineMs - this.nowFn();

    const tryAttempt = async (modelName: string): Promise<unknown> => {
      const budget = Math.min(this.timeoutMs, remaining());
      if (budget <= 0) {
        throw new GeminiUnavailableError('AI request deadline exceeded.');
      }
      return this.callModel(modelName, request, budget);
    };

    try {
      return await tryAttempt(this.primaryModel);
    } catch (err) {
      if (err instanceof GeminiUnavailableError) throw err;
      if (err instanceof SyntaxError) throw err;
      if (!this.isRetryableError(err)) {
        throw new GeminiUnavailableError();
      }
    }

    // One primary retry after 400 ms only if at least 10 s remain.
    if (remaining() >= MIN_REMAINING_FOR_PRIMARY_RETRY_MS) {
      await this.sleepFn(this.retryWaitMs);
      try {
        return await tryAttempt(this.primaryModel);
      } catch (err) {
        if (err instanceof GeminiUnavailableError) throw err;
        if (err instanceof SyntaxError) throw err;
        if (!this.isRetryableError(err)) {
          throw new GeminiUnavailableError();
        }
      }
    }

    // Fallback model if at least 6 s remain.
    if (this.fallbackModel && remaining() >= MIN_REMAINING_FOR_FALLBACK_OR_REPAIR_MS) {
      try {
        return await tryAttempt(this.fallbackModel);
      } catch (err) {
        if (err instanceof SyntaxError) throw err;
        throw new GeminiUnavailableError();
      }
    }

    throw new GeminiUnavailableError();
  }
}

export interface RunTutorModelArgs {
  model: TutorModel;
  allowed: AllowedContext;
  history: HistoryMessage[];
  currentMessage: string;
  prediction?: PredictionInput;
  deadlineMs?: number;
  nowFn?: () => number;
}

function formatZodIssues(error: ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    .join('; ');
}

/**
 * Execute Gemini generation within the shared 25 s deadline, with up to one
 * Zod schema repair retry or leak-filter regeneration retry (>= 6 s remaining).
 */
export async function runValidatedGeminiTurn(
  args: RunTutorModelArgs,
): Promise<GeminiTutorOutput> {
  const nowFn = args.nowFn ?? Date.now;
  const deadlineMs = args.deadlineMs ?? nowFn() + AI_REQUEST_DEADLINE_MS;
  const systemInstruction = buildSystemInstruction();
  let repairFeedback: string | undefined;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (deadlineMs - nowFn() <= 0) {
      throw new GeminiUnavailableError('AI request deadline exceeded.');
    }

    const userPrompt = buildUserPrompt({
      allowed: args.allowed,
      history: args.history,
      currentMessage: args.currentMessage,
      prediction: args.prediction,
      repairFeedback,
    });

    const canRetryAfterThis = () =>
      attempt === 0 && deadlineMs - nowFn() >= MIN_REMAINING_FOR_FALLBACK_OR_REPAIR_MS;

    let rawOutput: unknown;
    try {
      rawOutput = await args.model.generate({
        systemInstruction,
        userPrompt,
        deadlineMs,
      });
    } catch (err) {
      if (err instanceof SyntaxError && canRetryAfterThis()) {
        repairFeedback = 'Previous output was not valid JSON. Return strict JSON matching the schema.';
        continue;
      }
      throw new GeminiUnavailableError();
    }

    const parsed = GeminiOutputSchema.safeParse(rawOutput);
    if (!parsed.success) {
      if (canRetryAfterThis()) {
        repairFeedback = `Schema validation failed: ${formatZodIssues(parsed.error)}. Fix all fields.`;
        continue;
      }
      throw new GeminiUnavailableError();
    }

    const leakResult = validateGeminiOutputNoLeaks(parsed.data, args.allowed);
    if (!leakResult.ok) {
      if (canRetryAfterThis()) {
        repairFeedback = `Leak filter rejected your previous candidate (${leakResult.violation}). Regenerate without revealing any forbidden trace details.`;
        continue;
      }
      throw new GeminiUnavailableError();
    }

    return parsed.data;
  }

  throw new GeminiUnavailableError();
}
