import { ClinicalExtractionSchema, type AttemptTrace, type ClinicalExtraction, type ExtractResult, type PromptStrategy } from "@test-evals/shared";

import { buildPrompt } from "./prompt";

type AnthropicClient = {
  messages: {
    create: (input: Record<string, unknown>) => Promise<Record<string, any>>;
  };
};

async function createClient(): Promise<AnthropicClient> {
  const { env } = await import("@test-evals/env/server");
  const mod = await import("@anthropic-ai/sdk");
  const Anthropic = mod.default;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client as unknown as AnthropicClient;
}

function pickToolInput(response: Record<string, any>): ClinicalExtraction | null {
  const content = (response.content ?? []) as Array<Record<string, any>>;
  const toolUse = content.find((item) => item.type === "tool_use" && item.name === "clinical_extraction");
  return (toolUse?.input as ClinicalExtraction | undefined) ?? null;
}

export async function extractWithRetries(params: {
  transcript: string;
  strategy: PromptStrategy;
  model: string;
  maxAttempts?: number;
  clientOverride?: AnthropicClient;
}): Promise<ExtractResult> {
  const maxAttempts = params.maxAttempts ?? 3;
  const traces: AttemptTrace[] = [];
  const client = params.clientOverride ?? (await createClient());
  const started = Date.now();
  let feedback: string[] = [];
  let cacheReadInputTokens = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const prompt = buildPrompt(params.strategy, params.transcript, feedback);
    const request: Record<string, unknown> = {
      model: params.model,
      max_tokens: 1200,
      system: [
        {
          type: "text",
          text: prompt.system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: prompt.user }],
      tools: [
        {
          name: "clinical_extraction",
          description: "Return the extracted schema-conformant JSON.",
          input_schema: {
            type: "object",
            additionalProperties: false,
            required: ["chief_complaint", "vitals", "medications", "diagnoses", "plan", "follow_up"],
            properties: {
              chief_complaint: { type: "string", minLength: 1 },
              vitals: {
                type: "object",
                additionalProperties: false,
                required: ["bp", "hr", "temp_f", "spo2"],
                properties: {
                  bp: { type: ["string", "null"], pattern: "^[0-9]{2,3}/[0-9]{2,3}$" },
                  hr: { type: ["integer", "null"], minimum: 20, maximum: 250 },
                  temp_f: { type: ["number", "null"], minimum: 90, maximum: 110 },
                  spo2: { type: ["integer", "null"], minimum: 50, maximum: 100 },
                },
              },
              medications: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["name", "dose", "frequency", "route"],
                  properties: {
                    name: { type: "string", minLength: 1 },
                    dose: { type: ["string", "null"] },
                    frequency: { type: ["string", "null"] },
                    route: { type: ["string", "null"] },
                  },
                },
              },
              diagnoses: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["description"],
                  properties: {
                    description: { type: "string", minLength: 1 },
                    icd10: { type: "string", pattern: "^[A-Z][0-9]{2}(\\.[0-9A-Z]{1,4})?$" },
                  },
                },
              },
              plan: { type: "array", items: { type: "string", minLength: 1 } },
              follow_up: {
                type: "object",
                additionalProperties: false,
                required: ["interval_days", "reason"],
                properties: {
                  interval_days: { type: ["integer", "null"], minimum: 0, maximum: 730 },
                  reason: { type: ["string", "null"] },
                },
              },
            },
          },
          cache_control: { type: "ephemeral" },
        },
      ],
      tool_choice: { type: "tool", name: "clinical_extraction" },
    };

    const response = await client.messages.create(request);
    const toolInput = pickToolInput(response);
    const parsed = ClinicalExtractionSchema.safeParse(toolInput);
    const validationErrors = parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);

    const usage = (response.usage ?? {}) as Record<string, number>;
    cacheReadInputTokens += Number(usage.cache_read_input_tokens ?? 0);
    inputTokens += Number(usage.input_tokens ?? 0);
    outputTokens += Number(usage.output_tokens ?? 0);

    traces.push({
      attempt,
      request,
      response,
      validationErrors,
    });

    if (parsed.success) {
      return {
        prediction: parsed.data,
        traces,
        schemaValid: true,
        cacheReadInputTokens,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - started,
      };
    }

    feedback = validationErrors;
  }

  return {
    prediction: ClinicalExtractionSchema.parse({
      chief_complaint: "unknown",
      vitals: { bp: null, hr: null, temp_f: null, spo2: null },
      medications: [],
      diagnoses: [],
      plan: [],
      follow_up: { interval_days: null, reason: null },
    }),
    traces,
    schemaValid: false,
    cacheReadInputTokens,
    inputTokens,
    outputTokens,
    latencyMs: Date.now() - started,
  };
}
