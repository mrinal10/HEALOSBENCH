"use client";

import { useEffect, useMemo, useState } from "react";

import { env } from "@test-evals/env/web";
import { estimateRunCostUsd, formatDuration, formatScore, formatUsd } from "@/lib/eval-ui";
import NewRunButton from "./new-run-button";
import ActiveLearningPanel from "./active-learning-panel";

type RunRow = {
  id: string;
  strategy: string;
  model: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  totalCases: number;
  processedCases: number;
  cacheReadInputTokens: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  summary: Record<string, number>;
};

type ProgressSnapshot = Pick<
  RunRow,
  | "id"
  | "status"
  | "strategy"
  | "model"
  | "totalCases"
  | "processedCases"
  | "summary"
  | "cacheReadInputTokens"
  | "totalInputTokens"
  | "totalOutputTokens"
  | "updatedAt"
>;

function progressPercent(run: RunRow) {
  if (!run.totalCases) return 0;
  return Math.min(100, Math.max(0, Math.round((run.processedCases / run.totalCases) * 100)));
}

function isActive(run: RunRow) {
  return run.status === "running" || run.status === "pending";
}

export default function RunsClient({ initialRuns }: { initialRuns: RunRow[] }) {
  const [runs, setRuns] = useState(initialRuns);

  const handleRunCreated = async (runId: string) => {
    // Add new run to state immediately with placeholder data
    setRuns((current) => {
      // Check if run already exists (race condition with server fetch)
      if (current.some((r) => r.id === runId)) {
        return current;
      }

      const newRun: RunRow = {
        id: runId,
        strategy: "loading",
        model: "loading",
        status: "running",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        totalCases: 50,
        processedCases: 0,
        cacheReadInputTokens: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        summary: {},
      };
      return [newRun, ...current];
    });
  };

  const activeRuns = useMemo(() => runs.filter(isActive), [runs]);

  // Create stable dependency using sorted IDs
  const activeRunIds = useMemo(() =>
    activeRuns.map((run) => run.id).sort().join(","),
    [activeRuns]
  );

  useEffect(() => {
    if (!activeRunIds) return;

    const ids = activeRunIds.split(",");
    const sources = ids.map((runId) => {
      const source = new EventSource(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs/${runId}/events`);

      source.addEventListener("progress", (event) => {
        const snapshot = JSON.parse((event as MessageEvent).data) as ProgressSnapshot;
        setRuns((currentRuns) =>
          currentRuns.map((currentRun) =>
            currentRun.id === snapshot.id
              ? {
                  ...currentRun,
                  ...snapshot,
                }
              : currentRun,
          ),
        );
      });

      source.addEventListener("done", (event) => {
        const snapshot = JSON.parse((event as MessageEvent).data) as ProgressSnapshot;
        setRuns((currentRuns) =>
          currentRuns.map((currentRun) =>
            currentRun.id === snapshot.id
              ? {
                  ...currentRun,
                  ...snapshot,
                }
              : currentRun,
          ),
        );
        source.close();
      });

      source.onerror = () => {
        source.close();
      };

      return source;
    });

    return () => {
      sources.forEach((source) => source.close());
    };
  }, [activeRunIds]);

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Runs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Live progress updates stream in while runs are active.</p>
        </div>
        <NewRunButton onRunCreated={handleRunCreated} />
      </div>

      {activeRuns.length > 0 ? (
        <section className="mt-4 grid gap-3 md:grid-cols-2">
          {activeRuns.map((run) => {
            const pct = progressPercent(run);
            const estimate = estimateRunCostUsd(run.model, run.totalInputTokens, run.totalOutputTokens);
            return (
              <div key={run.id} className="rounded-xl border bg-background p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {run.strategy} · {run.model}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {run.processedCases}/{run.totalCases} cases complete
                    </p>
                  </div>
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">{pct}%</span>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-muted">
                  <div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Cache read: {run.cacheReadInputTokens}</span>
                  <span>{estimate == null ? "n/a" : formatUsd(estimate)}</span>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      <section className="mt-6 overflow-x-auto rounded-xl border bg-background shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/30 text-left">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Strategy</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Aggregate F1</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Cost</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => {
              const pct = progressPercent(run);
              const estimate = estimateRunCostUsd(run.model, run.totalInputTokens, run.totalOutputTokens);
              return (
                <tr key={run.id} className="border-b last:border-b-0">
                  <td className="px-4 py-3">
                    <a className="font-medium underline" href={`/runs/${run.id}`}>
                      {run.id.slice(0, 8)}
                    </a>
                  </td>
                  <td className="px-4 py-3">{run.strategy}</td>
                  <td className="px-4 py-3">{run.model}</td>
                  <td className="px-4 py-3">{run.status}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-32 rounded-full bg-muted">
                        <div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-muted-foreground">{pct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{formatScore(run.summary?.aggregateF1)}</td>
                  <td className="px-4 py-3">{formatDuration(run.createdAt, run.updatedAt)}</td>
                  <td className="px-4 py-3">{estimate == null ? "n/a" : formatUsd(estimate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <ActiveLearningPanel />
    </>
  );
}
