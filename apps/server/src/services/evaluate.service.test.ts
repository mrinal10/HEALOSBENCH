import { describe, expect, test } from "bun:test";

import type { ClinicalExtraction } from "@test-evals/shared";

import { detectHallucinations, evaluateCase } from "./evaluate.service";

const baseGold: ClinicalExtraction = {
  chief_complaint: "cough and sore throat",
  vitals: { bp: "120/80", hr: 80, temp_f: 99.1, spo2: 98 },
  medications: [{ name: "amoxicillin", dose: "10 mg", frequency: "twice daily", route: "PO" }],
  diagnoses: [{ description: "upper respiratory infection", icd10: "J06.9" }],
  plan: ["hydrate", "rest"],
  follow_up: { interval_days: 7, reason: "worse symptoms" },
};

describe("evaluateCase", () => {
  test("matches medications with fuzzy normalization", () => {
    const prediction: ClinicalExtraction = {
      ...baseGold,
      medications: [{ name: "Amoxycillin", dose: "10mg", frequency: "BID", route: "po" }],
    };
    const result = evaluateCase({
      gold: baseGold,
      prediction,
      transcript: "Taking amoxycillin 10mg BID by mouth.",
    });
    expect(result.metrics.medications.f1).toBe(1);
  });

  test("computes plan set F1 correctly", () => {
    const prediction: ClinicalExtraction = {
      ...baseGold,
      plan: ["hydrate", "rest", "vitamin c"],
    };
    const result = evaluateCase({ gold: baseGold, prediction, transcript: "hydrate rest" });
    expect(result.metrics.plan.precision).toBeCloseTo(2 / 3);
    expect(result.metrics.plan.recall).toBe(1);
  });

  test("detects hallucinations for unsupported values", () => {
    const prediction: ClinicalExtraction = {
      ...baseGold,
      diagnoses: [{ description: "pneumonia" }],
    };
    const flags = detectHallucinations("patient has sore throat and dry cough", prediction);
    expect(flags.length).toBeGreaterThan(0);
  });

  test("does not flag grounded values", () => {
    const prediction: ClinicalExtraction = { ...baseGold };
    const flags = detectHallucinations(
      "Chief complaint cough and sore throat. BP 120/80, HR 80, temp 99.1, SPO2 98. Amoxicillin 10 mg twice daily PO. Diagnosis upper respiratory infection J06.9. Plan hydrate and rest. Return in 7 days if worse symptoms.",
      prediction,
    );
    expect(flags.length).toBe(0);
  });
});
