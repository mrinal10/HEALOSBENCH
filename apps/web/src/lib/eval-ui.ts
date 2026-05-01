export const FIELD_KEYS = [
  "chiefComplaintScore",
  "vitalsScore",
  "medicationsF1",
  "diagnosesF1",
  "planF1",
  "followUpScore",
  "aggregateF1",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

const MODEL_PRICING_USD_PER_MILLION: Record<string, { input: number; output: number }> = {
  "claude-haiku-4-5-20251001": { input: 1, output: 5 },
};

function toNumber(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatScore(value: unknown) {
  return toNumber(value).toFixed(3);
}

export function formatUsd(value: number) {
  return `$${value.toFixed(4)}`;
}

export function estimateRunCostUsd(model: string, inputTokens: unknown, outputTokens: unknown) {
  const pricing = MODEL_PRICING_USD_PER_MILLION[model];
  if (!pricing) return null;
  const input = (toNumber(inputTokens) / 1_000_000) * pricing.input;
  const output = (toNumber(outputTokens) / 1_000_000) * pricing.output;
  return input + output;
}

export function formatDuration(start: string, end: string) {
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  const diff = Math.max(0, endTime - startTime);
  const seconds = Math.floor(diff / 1000);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

export function valueToDisplay(value: unknown) {
  if (value == null) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function highlightGrounding(transcript: string, prediction: Record<string, unknown>) {
  const snippets = Object.values(prediction)
    .filter((value) => typeof value === "string")
    .map((value) => String(value).trim())
    .filter((value) => value.length > 3);

  if (snippets.length === 0) return transcript;
  let output = transcript;
  for (const snippet of snippets) {
    const escaped = snippet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    output = output.replace(new RegExp(escaped, "ig"), (match) => `[[${match}]]`);
  }
  return output;
}
