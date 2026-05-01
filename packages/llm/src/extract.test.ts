import { expect, test } from "bun:test";

import { extractWithRetries } from "./extract";

test("retries when first tool output fails schema validation", async () => {
  let calls = 0;
  const client = {
    messages: {
      async create() {
        calls += 1;
        if (calls === 1) {
          return {
            content: [{ type: "tool_use", name: "clinical_extraction", input: { chief_complaint: "" } }],
            usage: {},
          };
        }
        return {
          content: [
            {
              type: "tool_use",
              name: "clinical_extraction",
              input: {
                chief_complaint: "cough",
                vitals: { bp: null, hr: null, temp_f: null, spo2: null },
                medications: [],
                diagnoses: [],
                plan: ["rest"],
                follow_up: { interval_days: null, reason: null },
              },
            },
          ],
          usage: {},
        };
      },
    },
  };

  const result = await extractWithRetries({
    transcript: "cough",
    strategy: "zero_shot",
    model: "test-model",
    clientOverride: client,
  });

  expect(calls).toBe(2);
  expect(result.schemaValid).toBe(true);
  expect(result.traces.length).toBe(2);
  expect(result.traces[0]?.validationErrors.length).toBeGreaterThan(0);
});

