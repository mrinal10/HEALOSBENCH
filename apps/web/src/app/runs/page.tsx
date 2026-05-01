import { env } from "@test-evals/env/web";
import RunsClient from "./runs-client";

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

async function getRuns() {
  const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs`, { cache: "no-store" });
  if (!response.ok) return [];
  const data = (await response.json()) as { runs: RunRow[] };
  return data.runs;
}

export default async function RunsPage() {
  const runs = await getRuns();
  return (
    <main className="mx-auto w-full max-w-6xl p-6">
      <RunsClient initialRuns={runs} />
    </main>
  );
}
