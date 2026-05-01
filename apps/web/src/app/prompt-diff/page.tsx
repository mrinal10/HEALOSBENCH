"use client";

import { useEffect, useMemo, useState } from "react";
import { env } from "@test-evals/env/web";
import { formatScore } from "@/lib/eval-ui";

type RunInfo = {
  id: string;
  strategy: string;
  model: string;
  promptHash: string;
  summary: Record<string, number>;
};

type CaseChange = {
  transcriptId: string;
  baselineF1: number;
  comparisonF1: number;
  delta: number;
};

type PromptDiffData = {
  baseline: RunInfo;
  comparison: RunInfo;
  promptHashChanged: boolean;
  regressions: CaseChange[];
  improvements: CaseChange[];
  unchanged: Array<{ transcriptId: string; f1: number }>;
  stats: {
    total: number;
    regressions: number;
    improvements: number;
    unchanged: number;
  };
};

type RunRow = {
  id: string;
  strategy: string;
  model: string;
  status: string;
  promptHash: string;
  summary: Record<string, number>;
  createdAt: string;
};

export default function PromptDiffPage() {
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [baseline, setBaseline] = useState("");
  const [comparison, setComparison] = useState("");
  const [diffData, setDiffData] = useState<PromptDiffData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { runs: RunRow[] };
      setRuns(data.runs.filter((r) => r.status === "completed"));
    })();
  }, []);

  useEffect(() => {
    if (!baseline || !comparison) {
      setError("Select two runs to compare.");
      setDiffData(null);
      return;
    }
    if (baseline === comparison) {
      setError("Choose two different runs.");
      setDiffData(null);
      return;
    }

    setError("");
    setIsLoading(true);

    void (async () => {
      try {
        const response = await fetch(
          `${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs/prompt-diff/${baseline}/${comparison}`,
        );
        if (!response.ok) {
          setError("Failed to load comparison data.");
          return;
        }
        const data = (await response.json()) as PromptDiffData;
        setDiffData(data);
      } catch (err) {
        console.error("Error fetching prompt diff:", err);
        setError("Failed to load comparison data.");
      } finally {
        setIsLoading(false);
      }
    })();
  }, [baseline, comparison]);

  const baselineRun = useMemo(() => runs.find((r) => r.id === baseline), [runs, baseline]);
  const comparisonRun = useMemo(() => runs.find((r) => r.id === comparison), [runs, comparison]);

  return (
    <main className="mx-auto w-full max-w-6xl p-6">
      <h1 className="text-xl font-semibold">Prompt Diff & Regression Analysis</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Compare two runs to see which cases regressed or improved. Useful for tracking prompt changes.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Baseline run</span>
          <select
            className="rounded border p-2 text-sm"
            value={baseline}
            onChange={(event) => setBaseline(event.target.value)}
          >
            <option value="">Select baseline</option>
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.id.slice(0, 8)} · {run.strategy} · {run.model} · {run.promptHash.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Comparison run</span>
          <select
            className="rounded border p-2 text-sm"
            value={comparison}
            onChange={(event) => setComparison(event.target.value)}
          >
            <option value="">Select comparison</option>
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.id.slice(0, 8)} · {run.strategy} · {run.model} · {run.promptHash.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}

      {isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading comparison...</p>
      ) : diffData && baselineRun && comparisonRun ? (
        <>
          {diffData.promptHashChanged ? (
            <div className="mt-4 rounded-lg border border-blue-500 bg-blue-50 p-3 text-sm dark:bg-blue-950">
              <p className="font-medium text-blue-900 dark:text-blue-100">Prompt hash changed</p>
              <p className="mt-1 text-xs text-blue-700 dark:text-blue-300">
                Baseline: {diffData.baseline.promptHash.slice(0, 16)} → Comparison:{" "}
                {diffData.comparison.promptHash.slice(0, 16)}
              </p>
            </div>
          ) : (
            <div className="mt-4 rounded-lg border p-3 text-sm">
              <p className="text-muted-foreground">Same prompt hash (no prompt changes detected)</p>
            </div>
          )}

          <section className="mt-5 grid gap-3 md:grid-cols-4">
            <div className="rounded border p-3">
              <p className="text-xs text-muted-foreground">Total cases</p>
              <p className="text-2xl font-semibold">{diffData.stats.total}</p>
            </div>
            <div className="rounded border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950">
              <p className="text-xs text-rose-600 dark:text-rose-400">Regressions</p>
              <p className="text-2xl font-semibold text-rose-700 dark:text-rose-300">{diffData.stats.regressions}</p>
            </div>
            <div className="rounded border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950">
              <p className="text-xs text-emerald-600 dark:text-emerald-400">Improvements</p>
              <p className="text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
                {diffData.stats.improvements}
              </p>
            </div>
            <div className="rounded border p-3">
              <p className="text-xs text-muted-foreground">Unchanged</p>
              <p className="text-2xl font-semibold">{diffData.stats.unchanged}</p>
            </div>
          </section>

          {diffData.regressions.length > 0 ? (
            <section className="mt-6 rounded-xl border bg-background shadow-sm">
              <div className="border-b p-4">
                <h2 className="font-semibold text-rose-700 dark:text-rose-400">
                  Regressions ({diffData.regressions.length})
                </h2>
                <p className="text-xs text-muted-foreground">Cases where performance got worse</p>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-left">
                    <th className="px-4 py-3">Case ID</th>
                    <th className="px-4 py-3">Baseline F1</th>
                    <th className="px-4 py-3">Comparison F1</th>
                    <th className="px-4 py-3">Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {diffData.regressions.map((item) => (
                    <tr key={item.transcriptId} className="border-b last:border-b-0">
                      <td className="px-4 py-3">
                        <a
                          className="font-medium underline"
                          href={`/runs/${diffData.comparison.id}?case=${item.transcriptId}`}
                        >
                          {item.transcriptId.slice(0, 8)}
                        </a>
                      </td>
                      <td className="px-4 py-3">{formatScore(item.baselineF1)}</td>
                      <td className="px-4 py-3">{formatScore(item.comparisonF1)}</td>
                      <td className="px-4 py-3 font-medium text-rose-600">{item.delta.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {diffData.improvements.length > 0 ? (
            <section className="mt-6 rounded-xl border bg-background shadow-sm">
              <div className="border-b p-4">
                <h2 className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Improvements ({diffData.improvements.length})
                </h2>
                <p className="text-xs text-muted-foreground">Cases where performance got better</p>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-left">
                    <th className="px-4 py-3">Case ID</th>
                    <th className="px-4 py-3">Baseline F1</th>
                    <th className="px-4 py-3">Comparison F1</th>
                    <th className="px-4 py-3">Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {diffData.improvements.slice(0, 10).map((item) => (
                    <tr key={item.transcriptId} className="border-b last:border-b-0">
                      <td className="px-4 py-3">
                        <a
                          className="font-medium underline"
                          href={`/runs/${diffData.comparison.id}?case=${item.transcriptId}`}
                        >
                          {item.transcriptId.slice(0, 8)}
                        </a>
                      </td>
                      <td className="px-4 py-3">{formatScore(item.baselineF1)}</td>
                      <td className="px-4 py-3">{formatScore(item.comparisonF1)}</td>
                      <td className="px-4 py-3 font-medium text-emerald-600">+{item.delta.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {diffData.improvements.length > 10 ? (
                <div className="p-3 text-center text-xs text-muted-foreground">
                  Showing top 10 of {diffData.improvements.length} improvements
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}
    </main>
  );
}