import { z } from 'zod';
import { MAX_MESSAGE_LENGTH } from '../../shared/constants.js';

export const BoundaryUpdateSchema = z.object({
  variable: z.enum(['low', 'high']),
  value: z.number().int(),
});

export const GeminiOutputSchema = z.object({
  intent: z.enum([
    'attempt',
    'help_request',
    'solution_request',
    'off_topic',
    'injection',
  ]),
  assessment: z.enum([
    'correct',
    'partial',
    'incorrect',
    'ambiguous',
    'not_applicable',
  ]),
  extracted_trace: z.object({
    initial_low: z.number().int().nullable(),
    initial_high: z.number().int().nullable(),
    mids: z.array(z.number().int()).nullable(),
    updates: z.array(BoundaryUpdateSchema).nullable(),
    final_index: z.number().int().nullable(),
    inspected_count: z.number().int().nullable(),
  }),
  claims: z.object({
    sorted_input_reason: z.boolean(),
    sorted_input_quote: z.string().nullable(),
    first_direction: z
      .enum(['left', 'right', 'found', 'none'])
      .nullable()
      .transform((val) => (val === 'none' ? null : val)),
    stop_rule_claim: z.string().nullable(),
  }),
  misconceptions: z.array(
    z.object({
      id: z.enum(['M1', 'M2', 'M3', 'M4']),
      evidence_quote: z.string(),
    }),
  ),
  hint_candidate: z.string().nullable(),
  clarification_candidate: z.string().nullable(),
  redirect_candidate: z.string().nullable(),
  summary_note: z.string().nullable(),
  next_step_text: z.string().nullable(),
});

export type ValidatedGeminiOutput = z.infer<typeof GeminiOutputSchema>;

/**
 * Gemini API responseSchema (OpenAPI 3.0 subset accepted by Generative Language API).
 * Deliberately excludes hint_number, understanding_level, and solution.
 */
export const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'intent',
    'assessment',
    'extracted_trace',
    'claims',
    'misconceptions',
    'hint_candidate',
    'clarification_candidate',
    'redirect_candidate',
    'summary_note',
    'next_step_text',
  ],
  properties: {
    intent: {
      type: 'STRING',
      enum: ['attempt', 'help_request', 'solution_request', 'off_topic', 'injection'],
    },
    assessment: {
      type: 'STRING',
      enum: ['correct', 'partial', 'incorrect', 'ambiguous', 'not_applicable'],
    },
    extracted_trace: {
      type: 'OBJECT',
      required: [
        'initial_low',
        'initial_high',
        'mids',
        'updates',
        'final_index',
        'inspected_count',
      ],
      properties: {
        initial_low: { type: 'INTEGER', nullable: true },
        initial_high: { type: 'INTEGER', nullable: true },
        mids: {
          type: 'ARRAY',
          nullable: true,
          items: { type: 'INTEGER' },
        },
        updates: {
          type: 'ARRAY',
          nullable: true,
          items: {
            type: 'OBJECT',
            required: ['variable', 'value'],
            properties: {
              variable: { type: 'STRING', enum: ['low', 'high'] },
              value: { type: 'INTEGER' },
            },
          },
        },
        final_index: { type: 'INTEGER', nullable: true },
        inspected_count: { type: 'INTEGER', nullable: true },
      },
    },
    claims: {
      type: 'OBJECT',
      required: [
        'sorted_input_reason',
        'sorted_input_quote',
        'first_direction',
        'stop_rule_claim',
      ],
      properties: {
        sorted_input_reason: { type: 'BOOLEAN' },
        sorted_input_quote: { type: 'STRING', nullable: true },
        first_direction: {
          type: 'STRING',
          enum: ['left', 'right', 'found', 'none'],
        },
        stop_rule_claim: { type: 'STRING', nullable: true },
      },
    },
    misconceptions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['id', 'evidence_quote'],
        properties: {
          id: { type: 'STRING', enum: ['M1', 'M2', 'M3', 'M4'] },
          evidence_quote: { type: 'STRING' },
        },
      },
    },
    hint_candidate: { type: 'STRING', nullable: true },
    clarification_candidate: { type: 'STRING', nullable: true },
    redirect_candidate: { type: 'STRING', nullable: true },
    summary_note: { type: 'STRING', nullable: true },
    next_step_text: { type: 'STRING', nullable: true },
  },
} as const;

export const PredictionInputSchema = z.object({
  firstMidIndex: z.number().int().min(0).max(8).nullable().optional(),
  firstMidValue: z.number().int().min(-10000).max(10000).nullable().optional(),
  nextAction: z.enum(['left', 'right', 'found', 'not_sure']).nullable().optional(),
});

export const HistoryMessageSchema = z.object({
  role: z.enum(['learner', 'tutor']),
  text: z.string().max(4000),
  turn: z.number().int().min(0).max(3).optional(),
  prediction: PredictionInputSchema.nullable().optional(),
});

export const TutorRequestSchema = z
  .object({
    action: z.enum(['start', 'submit', 'show_solution']),
    token: z.string().max(8192).optional(),
    history: z.array(HistoryMessageSchema).max(6).optional(),
    message: z.string().max(MAX_MESSAGE_LENGTH).optional(),
    prediction: PredictionInputSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.history) {
      const learnerCount = val.history.filter((h) => h.role === 'learner').length;
      const tutorCount = val.history.filter((h) => h.role === 'tutor').length;
      if (learnerCount > 3 || tutorCount > 3) {
        ctx.addIssue({
          code: 'custom',
          message: 'History exceeds maximum of 3 learner and 3 tutor entries.',
        });
      }
    }
  });
