import { describe, expect, test } from "bun:test";

import { idempotencyKey, pendingTranscriptIds, withBackoff } from "./run.helpers";

describe("run helpers", () => {
  test("resumability helper picks pending transcript ids", () => {
    const pending = pendingTranscriptIds(["case_001", "case_002", "case_003"], ["case_001", "case_003"]);
    expect(pending).toEqual(["case_002"]);
  });

  test("idempotency key is stable", () => {
    const a = idempotencyKey({
      strategy: "zero_shot",
      model: "haiku",
      transcriptId: "case_001",
      promptHash: "abc",
    });
    const b = idempotencyKey({
      strategy: "zero_shot",
      model: "haiku",
      transcriptId: "case_001",
      promptHash: "abc",
    });
    expect(a).toBe(b);
  });

  test("rate-limit backoff retries 429 then succeeds", async () => {
    let attempts = 0;
    const value = await withBackoff(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("429 rate limit");
      return "ok";
    });
    expect(value).toBe("ok");
    expect(attempts).toBe(3);
  });
});
