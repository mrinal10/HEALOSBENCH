import { env } from "@test-evals/env/web";
import RunDetailClient from "./run-detail-client";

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

async function getRun(id: string) {
  const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs/${id}`, { cache: "no-store" });
  if (!response.ok) return null;
  return (await response.json()) as RunDetail;
}

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getRun(id);
  if (!data) return <main className="p-6">Run not found</main>;
  return <RunDetailClient data={data} />;
}
