import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const evalRun = pgTable("eval_run", {
  id: text("id").primaryKey(),
  strategy: text("strategy").notNull(),
  model: text("model").notNull(),
  promptHash: text("prompt_hash").notNull(),
  status: text("status").notNull().default("pending"),
  totalCases: integer("total_cases").notNull().default(0),
  processedCases: integer("processed_cases").notNull().default(0),
  schemaInvalidCount: integer("schema_invalid_count").notNull().default(0),
  hallucinationCount: integer("hallucination_count").notNull().default(0),
  cacheReadInputTokens: integer("cache_read_input_tokens").notNull().default(0),
  totalInputTokens: integer("total_input_tokens").notNull().default(0),
  totalOutputTokens: integer("total_output_tokens").notNull().default(0),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const evalCaseResult = pgTable(
  "eval_case_result",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => evalRun.id, { onDelete: "cascade" }),
    transcriptId: text("transcript_id").notNull(),
    strategy: text("strategy").notNull(),
    model: text("model").notNull(),
    promptHash: text("prompt_hash").notNull(),
    status: text("status").notNull().default("completed"),
    transcript: text("transcript").notNull(),
    gold: jsonb("gold").$type<Record<string, unknown>>().notNull(),
    prediction: jsonb("prediction").$type<Record<string, unknown>>().notNull(),
    metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull(),
    hallucinations: jsonb("hallucinations").$type<Record<string, unknown>[]>().notNull().default([]),
    schemaValid: integer("schema_valid").notNull().default(1),
    cacheReadInputTokens: integer("cache_read_input_tokens").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("eval_case_result_run_id_idx").on(table.runId),
    uniqueIndex("eval_case_result_strategy_model_transcript_idx").on(
      table.strategy,
      table.model,
      table.transcriptId,
      table.promptHash,
    ),
  ],
);

export const evalAttemptTrace = pgTable(
  "eval_attempt_trace",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => evalRun.id, { onDelete: "cascade" }),
    transcriptId: text("transcript_id").notNull(),
    attempt: integer("attempt").notNull(),
    request: jsonb("request").$type<Record<string, unknown>>().notNull(),
    response: jsonb("response").$type<Record<string, unknown>>().notNull(),
    validationErrors: jsonb("validation_errors").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("eval_attempt_trace_run_case_idx").on(table.runId, table.transcriptId)],
);

