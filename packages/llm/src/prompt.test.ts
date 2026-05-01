import { expect, test } from "bun:test";

import { buildPrompt, promptHash } from "./prompt";

test("prompt hash is stable for same strategy and prompt", () => {
  const prompt = buildPrompt("zero_shot", "example transcript");
  const hashA = promptHash("zero_shot", prompt.system);
  const hashB = promptHash("zero_shot", prompt.system);
  expect(hashA).toBe(hashB);
});

