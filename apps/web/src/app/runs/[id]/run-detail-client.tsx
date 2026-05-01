"use client";

import { useMemo, useState } from "react";

import { FIELD_KEYS, formatScore, highlightGrounding, valueToDisplay } from "@/lib/eval-ui";

type RunDetail = {
  run: {
    id: string;
    strategy: string;
    model: string;
    summary: Record<string, number>;
  };
  cases: Array<{
    transcriptId: string;
    transcript: string;
    metrics: Record<string, unknown>;
    prediction: Record<string, unknown>;
    gold: Record<string, unknown>;
    hallucinations: Array<Record<string, unknown>>;
  }>;
  traces: Array<{
    transcriptId: string;
    attempt: number;
    request: Record<string, unknown>;
    response: Record<string, unknown>;
    validationErrors: string[];
  }>;
};

function metricValue(metrics: Record<string, unknown>, key: string) {
  return Number(metrics[key] ?? 0);
}

function winnerBadge(value: boolean) {
  return value ? "text-emerald-600" : "text-rose-600";
}

export default function RunDetailClient({ data }: { data: RunDetail }) {
  const [selectedId, setSelectedId] = useState(data.cases[0]?.transcriptId ?? "");
  const selectedCase = useMemo(
    () => data.cases.find((item) => item.transcriptId === selectedId) ?? data.cases[0],
    [data.cases, selectedId],
  );
  const caseTraces = useMemo(
    () => data.traces.filter((trace) => trace.transcriptId === selectedCase?.transcriptId),
    [data.traces, selectedCase?.transcriptId],
  );

  if (!selectedCase) return <main className="p-6">No cases found for this run</main>;

  return (
    <main className="mx-auto w-full max-w-7xl p-6">
      <h1 className="text-xl font-semibold">Run {data.run.id.slice(0, 8)}</h1>
      <p className="text-sm text-muted-foreground">
        {data.run.strategy} • {data.run.model} • {data.cases.length} cases
      </p>

      <section className="mt-4 grid grid-cols-2 gap-3 rounded border p-3 text-sm md:grid-cols-4">
        {FIELD_KEYS.map((field) => (
          <div key={field}>
            <p className="text-xs text-muted-foreground">{field}</p>
            <p className="font-medium">{formatScore(data.run.summary?.[field])}</p>
          </div>
        ))}
      </section>

      <h2 className="mt-6 text-lg font-medium">Case Scores</h2>
      <div className="mt-2 overflow-x-auto rounded border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b bg-muted/30 text-left">
              <th className="px-2 py-2">Case</th>
              <th className="px-2 py-2">Aggregate F1</th>
              <th className="px-2 py-2">Chief</th>
              <th className="px-2 py-2">Vitals</th>
              <th className="px-2 py-2">Meds</th>
              <th className="px-2 py-2">Dx</th>
              <th className="px-2 py-2">Plan</th>
              <th className="px-2 py-2">Follow-up</th>
            </tr>
          </thead>
          <tbody>
            {data.cases.map((item) => (
              <tr
                key={item.transcriptId}
                className={`cursor-pointer border-b ${selectedCase.transcriptId === item.transcriptId ? "bg-primary/10" : "hover:bg-muted/30"}`}
                onClick={() => setSelectedId(item.transcriptId)}
              >
                <td className="px-2 py-2 font-medium">{item.transcriptId}</td>
                <td className="px-2 py-2">{formatScore(metricValue(item.metrics, "aggregateF1"))}</td>
                <td className="px-2 py-2">{formatScore(metricValue(item.metrics, "chiefComplaintScore"))}</td>
                <td className="px-2 py-2">{formatScore(metricValue(item.metrics, "vitalsScore"))}</td>
                <td className="px-2 py-2">{formatScore((item.metrics.medications as { f1?: number } | undefined)?.f1 ?? 0)}</td>
                <td className="px-2 py-2">{formatScore((item.metrics.diagnoses as { f1?: number } | undefined)?.f1 ?? 0)}</td>
                <td className="px-2 py-2">{formatScore((item.metrics.plan as { f1?: number } | undefined)?.f1 ?? 0)}</td>
                <td className="px-2 py-2">{formatScore(metricValue(item.metrics, "followUpScore"))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-6 text-lg font-medium">Case Detail: {selectedCase.transcriptId}</h2>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        <div className="rounded border p-3">
          <p className="text-xs font-medium text-muted-foreground">Transcript grounding</p>
          <pre className="mt-1 whitespace-pre-wrap text-xs">{highlightGrounding(String(selectedCase.transcript), selectedCase.prediction)}</pre>
        </div>
        <div className="rounded border p-3">
          <p className="text-xs font-medium text-muted-foreground">Per-case metrics</p>
          <pre className="mt-1 overflow-x-auto text-xs">{JSON.stringify(selectedCase.metrics, null, 2)}</pre>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded border p-3">
          <p className="text-xs font-medium text-muted-foreground">Gold JSON</p>
          <pre className="mt-1 overflow-x-auto text-xs">{JSON.stringify(selectedCase.gold, null, 2)}</pre>
        </div>
        <div className="rounded border p-3">
          <p className="text-xs font-medium text-muted-foreground">Predicted JSON</p>
          <pre className="mt-1 overflow-x-auto text-xs">{JSON.stringify(selectedCase.prediction, null, 2)}</pre>
        </div>
      </div>

      <div className="mt-3 rounded border p-3">
        <p className="text-xs font-medium text-muted-foreground">Field-level diff</p>
        <table className="mt-2 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b text-left">
              <th className="py-1">Field</th>
              <th className="py-1">Gold</th>
              <th className="py-1">Predicted</th>
              <th className="py-1">Match</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(selectedCase.gold).map((field) => {
              const goldValue = (selectedCase.gold as Record<string, unknown>)[field];
              const predValue = (selectedCase.prediction as Record<string, unknown>)[field];
              const match = JSON.stringify(goldValue) === JSON.stringify(predValue);
              return (
                <tr key={field} className="border-b">
                  <td className="py-1">{field}</td>
                  <td className="py-1">{valueToDisplay(goldValue)}</td>
                  <td className="py-1">{valueToDisplay(predValue)}</td>
                  <td className={`py-1 font-medium ${winnerBadge(match)}`}>{match ? "match" : "diff"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 rounded border p-3">
        <p className="text-xs font-medium text-muted-foreground">LLM trace attempts</p>
        <div className="mt-2 space-y-2">
          {caseTraces.map((trace) => {
            const usage = (trace.response?.usage ?? {}) as Record<string, number>;
            return (
              <section key={`${trace.transcriptId}-${trace.attempt}`} className="rounded border p-2">
                <p className="text-xs font-medium">Attempt {trace.attempt}</p>
                <p className="text-xs text-muted-foreground">
                  Validation errors: {trace.validationErrors.length === 0 ? "none" : trace.validationErrors.join(", ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  Tokens: in={Number(usage.input_tokens ?? 0)} out={Number(usage.output_tokens ?? 0)} cache-read=
                  {Number(usage.cache_read_input_tokens ?? 0)}
                </p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs">Request/response</summary>
                  <pre className="mt-1 overflow-x-auto text-[11px]">{JSON.stringify({ request: trace.request, response: trace.response }, null, 2)}</pre>
                </details>
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
