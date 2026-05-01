"use client";

import { useEffect, useState } from "react";
import { env } from "@test-evals/env/web";

type ActiveLearningHint = {
  transcriptId: string;
  disagreement: number;
  strategies: number;
  meanF1: number;
  minF1: number;
  maxF1: number;
  cases: Array<{
    strategy: string;
    model: string;
    runId: string;
    aggregateF1: number;
  }>;
};

export default function ActiveLearningPanel() {
  const [hints, setHints] = useState<ActiveLearningHint[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs/active-learning`);
        if (!response.ok) return;
        const data = (await response.json()) as { hints: ActiveLearningHint[] };
        setHints(data.hints);
      } catch (error) {
        console.error("Failed to fetch active learning hints:", error);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  if (isLoading) {
    return (
      <section className="mt-6 rounded-xl border bg-background p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Active Learning Hints</h2>
        <p className="mt-1 text-sm text-muted-foreground">Loading...</p>
      </section>
    );
  }

  if (hints.length === 0) {
    return (
      <section className="mt-6 rounded-xl border bg-background p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Active Learning Hints</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Run at least 2 different strategies to see cases with highest disagreement.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-xl border bg-background p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Active Learning Hints</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Top 5 cases where strategies disagree the most. These cases may benefit from human review or additional training data.
      </p>

      <div className="mt-4 space-y-3">
        {hints.map((hint, index) => (
          <div key={hint.transcriptId} className="rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">
                  #{index + 1}: Case {hint.transcriptId.slice(0, 8)}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {hint.strategies} strategies compared · Disagreement: {hint.disagreement.toFixed(3)} (std dev)
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">F1 Range</p>
                <p className="text-sm font-medium">
                  {hint.minF1.toFixed(3)} - {hint.maxF1.toFixed(3)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-2 md:grid-cols-3">
              {hint.cases.map((caseData) => (
                <a
                  key={`${caseData.runId}-${caseData.strategy}`}
                  href={`/runs/${caseData.runId}`}
                  className="rounded border p-2 text-xs hover:bg-muted"
                >
                  <p className="font-medium">{caseData.strategy}</p>
                  <p className="text-muted-foreground">F1: {caseData.aggregateF1.toFixed(3)}</p>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}