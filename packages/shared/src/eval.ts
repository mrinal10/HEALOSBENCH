import type { ClinicalExtraction } from "./extraction";

export type PromptStrategy = "zero_shot" | "few_shot" | "cot";

export type HallucinationFlag = {
  field: string;
  value: string;
  reason: "not_grounded";
};

export type CaseMetrics = {
  chiefComplaintScore: number;
  vitalsScore: number;
  medications: { precision: number; recall: number; f1: number };
  diagnoses: { f1: number; icd10Bonus: number };
  plan: { precision: number; recall: number; f1: number };
  followUpScore: number;
  aggregateF1: number;
};

export type RunSummary = {
  aggregateF1: number;
  chiefComplaintScore: number;
  vitalsScore: number;
  medicationsF1: number;
  diagnosesF1: number;
  planF1: number;
  followUpScore: number;
  schemaInvalidRate: number;
  hallucinationRate: number;
};

export type AttemptTrace = {
  attempt: number;
  request: Record<string, unknown>;
  response: Record<string, unknown>;
  validationErrors: string[];
};

export type ExtractResult = {
  prediction: ClinicalExtraction;
  traces: AttemptTrace[];
  schemaValid: boolean;
  cacheReadInputTokens: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

