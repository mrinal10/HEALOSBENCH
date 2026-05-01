import { db } from "@test-evals/db";
import { evalCaseResult } from "@test-evals/db/schema/eval";
import { eq } from "drizzle-orm";

export async function getActiveLearningHints() {
  // Fetch all completed case results
  const allCases = await db.select().from(evalCaseResult).where(eq(evalCaseResult.status, "completed"));

  // Group by transcript_id
  const byTranscript = new Map<string, Array<{ strategy: string; aggregateF1: number }>>();

  for (const caseResult of allCases) {
    const metrics = caseResult.metrics as { aggregateF1: number };
    const key = caseResult.transcriptId;

    if (!byTranscript.has(key)) {
      byTranscript.set(key, []);
    }

    byTranscript.get(key)!.push({
      strategy: caseResult.strategy,
      aggregateF1: metrics.aggregateF1 ?? 0,
    });
  }

  // Calculate disagreement (variance) for each transcript
  const disagreements: Array<{
    transcriptId: string;
    disagreement: number;
    strategies: number;
    meanF1: number;
    minF1: number;
    maxF1: number;
  }> = [];

  for (const [transcriptId, results] of byTranscript.entries()) {
    if (results.length < 2) continue; // Need at least 2 strategies to compare

    const f1Scores = results.map((r) => r.aggregateF1);
    const mean = f1Scores.reduce((sum, val) => sum + val, 0) / f1Scores.length;
    const variance = f1Scores.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / f1Scores.length;
    const stdDev = Math.sqrt(variance);

    disagreements.push({
      transcriptId,
      disagreement: stdDev,
      strategies: results.length,
      meanF1: mean,
      minF1: Math.min(...f1Scores),
      maxF1: Math.max(...f1Scores),
    });
  }

  // Sort by disagreement (highest first) and take top 5
  disagreements.sort((a, b) => b.disagreement - a.disagreement);
  const top5 = disagreements.slice(0, 5);

  // Fetch full case details for top 5
  const hints = await Promise.all(
    top5.map(async (item) => {
      const cases = allCases.filter((c) => c.transcriptId === item.transcriptId);
      return {
        transcriptId: item.transcriptId,
        disagreement: item.disagreement,
        strategies: item.strategies,
        meanF1: item.meanF1,
        minF1: item.minF1,
        maxF1: item.maxF1,
        cases: cases.map((c) => ({
          strategy: c.strategy,
          model: c.model,
          runId: c.runId,
          aggregateF1: (c.metrics as { aggregateF1: number }).aggregateF1 ?? 0,
        })),
      };
    }),
  );

  return hints;
}