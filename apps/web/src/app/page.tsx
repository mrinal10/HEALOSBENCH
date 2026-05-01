import Link from "next/link";

export default function HealosbenchPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <section className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="inline-flex items-center rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
          Synthetic Clinical Eval Harness
        </div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight">Healosbench</h1>
        <p className="mt-3 max-w-3xl text-base text-muted-foreground">
        Evaluation harness for structured medical transcript extraction across prompt strategies and models.
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Link
            className="group rounded-xl border bg-background p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            href="/runs"
          >
            <p className="text-lg font-medium">Runs</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Track run status, aggregate F1, cost, duration, and per-case results.
            </p>
            <p className="mt-4 text-xs text-primary group-hover:underline">Open runs →</p>
          </Link>
          <Link
            className="group rounded-xl border bg-background p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            href="/compare"
          >
            <p className="text-lg font-medium">Compare</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Compare two runs by field-level deltas with clear winners.
            </p>
            <p className="mt-4 text-xs text-primary group-hover:underline">Open compare →</p>
          </Link>
        </div>

        <section className="mt-6 rounded-xl border bg-background p-5 shadow-sm">
          <p className="font-medium">What this app shows</p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            <li>Per-field metrics: exact, fuzzy, numeric-tolerant, and set-F1.</li>
            <li>Schema retry traces and grounded-vs-hallucinated outputs.</li>
            <li>Prompt hash and caching token counters per run.</li>
          </ul>
        </section>

        <div className="mt-4 text-xs text-muted-foreground">
          API server: <code>http://localhost:8787</code> • UI: <code>http://localhost:3001</code>
        </div>
      </section>
    </main>
  );
}
