import { db } from "@test-evals/db";
import { evalCaseResult, evalRun } from "@test-evals/db/schema/eval";
import { eq } from "drizzle-orm";

export async function getPromptDiff(baselineRunId: string, comparisonRunId: string) {
  // Fetch both runs
  const [baselineRun] = await db.select().from(evalRun).where(eq(evalRun.id, baselineRunId)).limit(1);
  const [comparisonRun] = await db.select().from(evalRun).where(eq(evalRun.id, comparisonRunId)).limit(1);

  if (!baselineRun || !comparisonRun) {
    return null;
  }

  // Fetch case results for both runs
  const baselineCases = await db.select().from(evalCaseResult).where(eq(evalCaseResult.runId, baselineRunId));
  const comparisonCases = await db.select().from(evalCaseResult).where(eq(evalCaseResult.runId, comparisonRunId));

  // Create maps for easy lookup
  const baselineMap = new Map(baselineCases.map((c) => [c.transcriptId, c]));
  const comparisonMap = new Map(comparisonCases.map((c) => [c.transcriptId, c]));

  // Find regressions (cases where F1 got worse)
  const regressions: Array<{
    transcriptId: string;
    baselineF1: number;
    comparisonF1: number;
    delta: number;
  }> = [];

  const improvements: Array<{
    transcriptId: string;
    baselineF1: number;
    comparisonF1: number;
    delta: number;
  }> = [];

  const unchanged: Array<{
    transcriptId: string;
    f1: number;
  }> = [];

  // Compare cases that exist in both runs
  for (const [transcriptId, baselineCase] of baselineMap.entries()) {
    const comparisonCase = comparisonMap.get(transcriptId);
    if (!comparisonCase) continue;

    const baselineF1 = (baselineCase.metrics as { aggregateF1: number }).aggregateF1 ?? 0;
    const comparisonF1 = (comparisonCase.metrics as { aggregateF1: number }).aggregateF1 ?? 0;
    const delta = comparisonF1 - baselineF1;

    if (Math.abs(delta) < 0.001) {
      unchanged.push({ transcriptId, f1: baselineF1 });
    } else if (delta < 0) {
      regressions.push({ transcriptId, baselineF1, comparisonF1, delta });
    } else {
      improvements.push({ transcriptId, baselineF1, comparisonF1, delta });
    }
  }

  // Sort by absolute delta (biggest changes first)
  regressions.sort((a, b) => a.delta - b.delta); // Most negative first
  improvements.sort((a, b) => b.delta - a.delta); // Most positive first

  return {
    baseline: {
      id: baselineRun.id,
      strategy: baselineRun.strategy,
      model: baselineRun.model,
      promptHash: baselineRun.promptHash,
      summary: baselineRun.summary,
    },
    comparison: {
      id: comparisonRun.id,
      strategy: comparisonRun.strategy,
      model: comparisonRun.model,
      promptHash: comparisonRun.promptHash,
      summary: comparisonRun.summary,
    },
    promptHashChanged: baselineRun.promptHash !== comparisonRun.promptHash,
    regressions,
    improvements,
    unchanged,
    stats: {
      total: baselineMap.size,
      regressions: regressions.length,
      improvements: improvements.length,
      unchanged: unchanged.length,
    },
  };
}