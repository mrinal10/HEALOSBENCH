import { randomUUID } from "node:crypto";

import { db } from "@test-evals/db";
import { evalAttemptTrace, evalCaseResult, evalRun } from "@test-evals/db/schema/eval";
import { and, eq, sql } from "drizzle-orm";
import type { PromptStrategy, RunSummary } from "@test-evals/shared";

import { loadAllCases } from "../lib/dataset";
import { evaluateCase } from "./evaluate.service";
import { resolvePromptHash, runExtraction } from "./extract.service";
import { pendingTranscriptIds, withBackoff } from "./run.helpers";

type RunInput = {
  strategy: PromptStrategy;
  model: string;
  force?: boolean;
};

function aggregateSummaries(values: Array<{ aggregateF1: number; chiefComplaintScore: number; vitalsScore: number; medicationsF1: number; diagnosesF1: number; planF1: number; followUpScore: number; hallucinations: number; schemaValid: boolean }>): RunSummary {
  const count = values.length || 1;
  const sum = values.reduce(
    (acc, value) => {
      acc.aggregateF1 += value.aggregateF1;
      acc.chiefComplaintScore += value.chiefComplaintScore;
      acc.vitalsScore += value.vitalsScore;
      acc.medicationsF1 += value.medicationsF1;
      acc.diagnosesF1 += value.diagnosesF1;
      acc.planF1 += value.planF1;
      acc.followUpScore += value.followUpScore;
      acc.hallucinations += value.hallucinations;
      if (!value.schemaValid) acc.schemaInvalids += 1;
      return acc;
    },
    {
      aggregateF1: 0,
      chiefComplaintScore: 0,
      vitalsScore: 0,
      medicationsF1: 0,
      diagnosesF1: 0,
      planF1: 0,
      followUpScore: 0,
      hallucinations: 0,
      schemaInvalids: 0,
    },
  );
  return {
    aggregateF1: sum.aggregateF1 / count,
    chiefComplaintScore: sum.chiefComplaintScore / count,
    vitalsScore: sum.vitalsScore / count,
    medicationsF1: sum.medicationsF1 / count,
    diagnosesF1: sum.diagnosesF1 / count,
    planF1: sum.planF1 / count,
    followUpScore: sum.followUpScore / count,
    schemaInvalidRate: sum.schemaInvalids / count,
    hallucinationRate: sum.hallucinations / count,
  };
}

async function findExistingRun(input: RunInput, promptHash: string) {
  const [run] = await db
    .select()
    .from(evalRun)
    .where(
      and(
        eq(evalRun.strategy, input.strategy),
        eq(evalRun.model, input.model),
        eq(evalRun.promptHash, promptHash),
        eq(evalRun.status, "completed"),
      ),
    )
    .orderBy(sql`${evalRun.createdAt} desc`)
    .limit(1);
  return run;
}

export async function createRun(input: RunInput) {
  const promptHash = resolvePromptHash(input.strategy);
  if (!input.force) {
    const existing = await findExistingRun(input, promptHash);
    if (existing) return { runId: existing.id, cached: true };
  }
  const id = randomUUID();
  const cases = loadAllCases();
  await db.insert(evalRun).values({
    id,
    strategy: input.strategy,
    model: input.model,
    promptHash,
    status: "running",
    totalCases: cases.length,
  });
  return { runId: id, cached: false };
}

async function processCase(runId: string, model: string, strategy: PromptStrategy, promptHash: string, transcriptId: string) {
  const existing = await db
    .select({ id: evalCaseResult.id })
    .from(evalCaseResult)
    .where(and(eq(evalCaseResult.runId, runId), eq(evalCaseResult.transcriptId, transcriptId)))
    .limit(1);
  if (existing.length > 0) return;

  const { transcript, gold } = loadAllCases().find((item) => item.transcriptId === transcriptId)!;
  const extract = await withBackoff(() => runExtraction({ transcript, strategy, model }));
  const evaluated = evaluateCase({ gold, prediction: extract.prediction, transcript });

  await db.transaction(async (tx) => {
    await tx.insert(evalCaseResult).values({
      id: randomUUID(),
      runId,
      transcriptId,
      strategy,
      model,
      promptHash,
      transcript,
      gold: gold as unknown as Record<string, unknown>,
      prediction: extract.prediction as unknown as Record<string, unknown>,
      metrics: evaluated.metrics as unknown as Record<string, unknown>,
      hallucinations: evaluated.hallucinations as unknown as Record<string, unknown>[],
      schemaValid: extract.schemaValid ? 1 : 0,
      cacheReadInputTokens: extract.cacheReadInputTokens,
      inputTokens: extract.inputTokens,
      outputTokens: extract.outputTokens,
      latencyMs: extract.latencyMs,
      status: "completed",
    });

    for (const trace of extract.traces) {
      await tx.insert(evalAttemptTrace).values({
        id: randomUUID(),
        runId,
        transcriptId,
        attempt: trace.attempt,
        request: trace.request,
        response: trace.response,
        validationErrors: trace.validationErrors,
      });
    }

    await tx
      .update(evalRun)
      .set({
        processedCases: sql`${evalRun.processedCases} + 1`,
        schemaInvalidCount: sql`${evalRun.schemaInvalidCount} + ${extract.schemaValid ? 0 : 1}`,
        hallucinationCount: sql`${evalRun.hallucinationCount} + ${evaluated.hallucinations.length}`,
        cacheReadInputTokens: sql`${evalRun.cacheReadInputTokens} + ${extract.cacheReadInputTokens}`,
        totalInputTokens: sql`${evalRun.totalInputTokens} + ${extract.inputTokens}`,
        totalOutputTokens: sql`${evalRun.totalOutputTokens} + ${extract.outputTokens}`,
      })
      .where(eq(evalRun.id, runId));
  });
}

async function processInBatches(items: string[], concurrency: number, worker: (item: string) => Promise<void>) {
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, concurrency) }).map(async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index]!);
    }
  });
  await Promise.all(runners);
}

export async function resumeRun(runId: string) {
  const [run] = await db.select().from(evalRun).where(eq(evalRun.id, runId)).limit(1);
  if (!run) throw new Error(`Run not found: ${runId}`);

  const allCases = loadAllCases().map((item) => item.transcriptId);
  const completed = await db
    .select({ transcriptId: evalCaseResult.transcriptId })
    .from(evalCaseResult)
    .where(eq(evalCaseResult.runId, runId));
  const pending = pendingTranscriptIds(
    allCases,
    completed.map((item) => item.transcriptId),
  );

  await db.update(evalRun).set({ status: "running" }).where(eq(evalRun.id, runId));
  await processInBatches(pending, 4, async (transcriptId) => {
    await processCase(run.id, run.model, run.strategy as PromptStrategy, run.promptHash, transcriptId);
  });

  const rows = await db.select().from(evalCaseResult).where(eq(evalCaseResult.runId, runId));
  const summary = aggregateSummaries(
    rows.map((row) => {
      const metrics = row.metrics as unknown as {
        aggregateF1: number;
        chiefComplaintScore: number;
        vitalsScore: number;
        medications: { f1: number };
        diagnoses: { f1: number };
        plan: { f1: number };
        followUpScore: number;
      };
      const hallucinations = (row.hallucinations as unknown as unknown[]).length;
      return {
        aggregateF1: metrics.aggregateF1,
        chiefComplaintScore: metrics.chiefComplaintScore,
        vitalsScore: metrics.vitalsScore,
        medicationsF1: metrics.medications.f1,
        diagnosesF1: metrics.diagnoses.f1,
        planF1: metrics.plan.f1,
        followUpScore: metrics.followUpScore,
        hallucinations,
        schemaValid: row.schemaValid === 1,
      };
    }),
  );

  await db.update(evalRun).set({ status: "completed", summary }).where(eq(evalRun.id, runId));
  return { runId, summary };
}

export async function startRun(input: RunInput) {
  const created = await createRun(input);
  if (created.cached) {
    const [run] = await db.select().from(evalRun).where(eq(evalRun.id, created.runId)).limit(1);
    return { runId: created.runId, cached: true, summary: run?.summary ?? {} };
  }
  // Start processing in the background without blocking
  resumeRun(created.runId).catch((error) => {
    console.error(`Background run ${created.runId} failed:`, error);
    db.update(evalRun).set({ status: "failed" }).where(eq(evalRun.id, created.runId)).catch(console.error);
  });
  return { runId: created.runId, cached: false, summary: {} };
}

export async function listRuns() {
  return db.select().from(evalRun).orderBy(sql`${evalRun.createdAt} desc`);
}

export async function getRun(runId: string) {
  const [run] = await db.select().from(evalRun).where(eq(evalRun.id, runId)).limit(1);
  if (!run) return null;
  const cases = await db.select().from(evalCaseResult).where(eq(evalCaseResult.runId, runId));
  const traces = await db.select().from(evalAttemptTrace).where(eq(evalAttemptTrace.runId, runId));
  return { run, cases, traces };
}

export async function getRunProgress(runId: string) {
  const [run] = await db.select().from(evalRun).where(eq(evalRun.id, runId)).limit(1);
  if (!run) return null;
  return {
    id: run.id,
    status: run.status,
    strategy: run.strategy,
    model: run.model,
    totalCases: run.totalCases,
    processedCases: run.processedCases,
    summary: run.summary,
    cacheReadInputTokens: run.cacheReadInputTokens,
    totalInputTokens: run.totalInputTokens,
    totalOutputTokens: run.totalOutputTokens,
    updatedAt: run.updatedAt,
  };
}
