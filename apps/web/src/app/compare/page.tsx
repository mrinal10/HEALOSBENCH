"use client";

import { useEffect, useMemo, useState } from "react";

import { env } from "@test-evals/env/web";
import { FIELD_KEYS, formatScore } from "@/lib/eval-ui";

type RunRow = {
  id: string;
  strategy: string;
  model: string;
  status: string;
  summary: Record<string, number>;
  createdAt: string;
};

type DiffRow = {
  field: string;
  left: number;
  right: number;
  delta: number;
  winner: "Left" | "Right" | "Tie";
};

export default function ComparePage() {
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { runs: RunRow[] };
      setRuns(data.runs);
      if (data.runs.length >= 2) {
        setLeft(data.runs[0]!.id);
        setRight(data.runs[1]!.id);
      }
    })();
  }, []);

  const leftRun = useMemo(() => runs.find((run) => run.id === left) ?? null, [runs, left]);
  const rightRun = useMemo(() => runs.find((run) => run.id === right) ?? null, [runs, right]);

  const diffRows = useMemo<DiffRow[]>(() => {
    if (!leftRun || !rightRun) return [];
    return FIELD_KEYS.map((field) => {
      const leftValue = Number(leftRun.summary?.[field] ?? 0);
      const rightValue = Number(rightRun.summary?.[field] ?? 0);
      const delta = rightValue - leftValue;
      return {
        field,
        left: leftValue,
        right: rightValue,
        delta,
        winner: delta > 0 ? "Right" : delta < 0 ? "Left" : "Tie",
      };
    }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  }, [leftRun, rightRun]);

  const winnerStats = useMemo(() => {
    return diffRows.reduce(
      (acc, row) => {
        if (row.winner === "Left") acc.left += 1;
        if (row.winner === "Right") acc.right += 1;
        if (row.winner === "Tie") acc.tie += 1;
        return acc;
      },
      { left: 0, right: 0, tie: 0 },
    );
  }, [diffRows]);

  useEffect(() => {
    if (!left || !right) setError("Select two runs to compare.");
    else if (left === right) setError("Choose two different runs.");
    else setError("");
  }, [left, right]);

  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <h1 className="text-xl font-semibold">Compare Runs</h1>
      <p className="mt-1 text-sm text-muted-foreground">Per-field deltas and winner breakdown by strategy/model.</p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Left run</span>
          <select className="rounded border p-2 text-sm" value={left} onChange={(event) => setLeft(event.target.value)}>
            <option value="">Select run</option>
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.id.slice(0, 8)} · {run.strategy} · {run.model}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Right run</span>
          <select className="rounded border p-2 text-sm" value={right} onChange={(event) => setRight(event.target.value)}>
            <option value="">Select run</option>
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.id.slice(0, 8)} · {run.strategy} · {run.model}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}

      {leftRun && rightRun && !error ? (
        <>
          <section className="mt-5 grid gap-3 md:grid-cols-3">
            <div className="rounded border p-3">
              <p className="text-xs text-muted-foreground">Left wins</p>
              <p className="text-2xl font-semibold">{winnerStats.left}</p>
            </div>
            <div className="rounded border p-3">
              <p className="text-xs text-muted-foreground">Right wins</p>
              <p className="text-2xl font-semibold">{winnerStats.right}</p>
            </div>
            <div className="rounded border p-3">
              <p className="text-xs text-muted-foreground">Ties</p>
              <p className="text-2xl font-semibold">{winnerStats.tie}</p>
            </div>
          </section>

          <section className="mt-4 rounded border p-3">
            <p className="text-sm font-medium">
              Left: {leftRun.id.slice(0, 8)} ({leftRun.strategy}) vs Right: {rightRun.id.slice(0, 8)} ({rightRun.strategy})
            </p>
            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-1">Field</th>
                  <th className="py-1">Left</th>
                  <th className="py-1">Right</th>
                  <th className="py-1">Delta (R-L)</th>
                  <th className="py-1">Winner</th>
                </tr>
              </thead>
              <tbody>
                {diffRows.map((row) => (
                  <tr key={row.field} className="border-b">
                    <td className="py-1">{row.field}</td>
                    <td className="py-1">{formatScore(row.left)}</td>
                    <td className="py-1">{formatScore(row.right)}</td>
                    <td className={`py-1 font-medium ${row.delta >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{row.delta.toFixed(3)}</td>
                    <td className="py-1">{row.winner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}
    </main>
  );
}
