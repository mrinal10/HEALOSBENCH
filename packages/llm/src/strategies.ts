export type PromptStrategy = "zero_shot" | "few_shot" | "cot";

export const PromptStrategies = {
  zero_shot: {
    id: "zero_shot",
    system: "You extract structured clinical information from transcripts.",
  },
  few_shot: {
    id: "few_shot",
    system:
      "You extract structured clinical information from transcripts. Use the examples to match style and normalization.",
  },
  cot: {
    id: "cot",
    system:
      "You extract structured clinical information from transcripts. Think step-by-step privately, but output only the final structured JSON.",
  },
} as const;

