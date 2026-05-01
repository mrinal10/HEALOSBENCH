import { extractWithRetries, buildPrompt, promptHash } from "@test-evals/llm";
import type { ExtractResult, PromptStrategy } from "@test-evals/shared";

export function resolvePromptHash(strategy: PromptStrategy) {
  const prompt = buildPrompt(strategy, "hash-placeholder");
  return promptHash(strategy, prompt.system);
}

export async function runExtraction(params: {
  transcript: string;
  strategy: PromptStrategy;
  model: string;
}) {
  const result: ExtractResult = await extractWithRetries({
    transcript: params.transcript,
    strategy: params.strategy,
    model: params.model,
    maxAttempts: 3,
  });
  return result;
}

