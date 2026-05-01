export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withBackoff<T>(work: () => Promise<T>) {
  let attempt = 0;
  while (true) {
    try {
      return await work();
    } catch (error) {
      attempt += 1;
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("429") || attempt >= 4) throw error;
      const backoff = 400 * 2 ** (attempt - 1) + Math.floor(Math.random() * 150);
      await sleep(backoff);
    }
  }
}

export function pendingTranscriptIds(allIds: string[], completedIds: string[]) {
  const completed = new Set(completedIds);
  return allIds.filter((id) => !completed.has(id));
}

export function idempotencyKey(params: {
  strategy: string;
  model: string;
  transcriptId: string;
  promptHash: string;
}) {
  return `${params.strategy}::${params.model}::${params.transcriptId}::${params.promptHash}`;
}

