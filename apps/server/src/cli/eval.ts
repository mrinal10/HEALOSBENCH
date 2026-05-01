import { env } from "@test-evals/env/server";
import { getRun, startRun } from "../services/run.service";

type Strategy = "zero_shot" | "few_shot" | "cot";

async function waitForCompletion(runId: string) {
  const startTime = Date.now();
  let lastProcessed = 0;

  while (true) {
    const run = await getRun(runId);
    if (!run) {
      throw new Error(`Run ${runId} not found`);
    }

    const { status } = run.run;
    const processed = run.run.processedCases ?? 0;
    const total = run.run.totalCases ?? 0;

    // Show progress update if changed
    if (processed !== lastProcessed) {
      const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      console.log(`[${elapsed}s] Progress: ${processed}/${total} cases (${pct}%)`);
      lastProcessed = processed;
    }

    if (status === "completed") {
      console.log("\n✅ Run completed successfully\n");
      return run;
    }

    if (status === "failed") {
      console.log("\n❌ Run failed\n");
      throw new Error(run.run.error ?? "Run failed");
    }

    // Poll every 2 seconds
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

function formatTable(summary: Record<string, unknown>) {
  const fields = [
    { key: "aggregateF1", label: "Aggregate F1" },
    { key: "chiefComplaintScore", label: "Chief Complaint" },
    { key: "vitalsScore", label: "Vitals" },
    { key: "medicationsF1", label: "Medications F1" },
    { key: "diagnosesF1", label: "Diagnoses F1" },
    { key: "planF1", label: "Plan F1" },
    { key: "followUpScore", label: "Follow-up" },
  ];

  console.log("┌─────────────────────┬─────────┐");
  console.log("│ Metric              │ Score   │");
  console.log("├─────────────────────┼─────────┤");

  for (const field of fields) {
    const value = summary[field.key];
    const score = typeof value === "number" ? value.toFixed(3) : "N/A";
    const label = field.label.padEnd(19);
    console.log(`│ ${label} │ ${score.padStart(7)} │`);
  }

  console.log("└─────────────────────┴─────────┘");
}

function formatMetadata(run: any) {
  const cacheReadTokens = run.run.cacheReadInputTokens ?? 0;
  const totalInputTokens = run.run.totalInputTokens ?? 0;
  const totalOutputTokens = run.run.totalOutputTokens ?? 0;
  const schemaInvalidCount = run.run.schemaInvalidCount ?? 0;
  const hallucinationCount = run.run.hallucinationCount ?? 0;

  // Estimate cost (Haiku pricing)
  const pricing = run.run.model.includes("sonnet")
    ? { input: 3.0, output: 15.0, cacheRead: 0.3 }
    : { input: 0.8, output: 4.0, cacheRead: 0.08 };

  const regularInputTokens = totalInputTokens - cacheReadTokens;
  const costUsd =
    (regularInputTokens * pricing.input +
      cacheReadTokens * pricing.cacheRead +
      totalOutputTokens * pricing.output) /
    1_000_000;

  console.log("\n📊 Run Metadata");
  console.log("─────────────────────────────────");
  console.log(`Run ID:              ${run.run.id}`);
  console.log(`Strategy:            ${run.run.strategy}`);
  console.log(`Model:               ${run.run.model}`);
  console.log(`Total Cases:         ${run.run.totalCases}`);
  console.log(`Schema Invalid:      ${schemaInvalidCount}`);
  console.log(`Hallucinations:      ${hallucinationCount}`);
  console.log();
  console.log(`Input Tokens:        ${totalInputTokens.toLocaleString()}`);
  console.log(`  - Cache Read:      ${cacheReadTokens.toLocaleString()}`);
  console.log(`  - Regular:         ${regularInputTokens.toLocaleString()}`);
  console.log(`Output Tokens:       ${totalOutputTokens.toLocaleString()}`);
  console.log(`Estimated Cost:      $${costUsd.toFixed(4)}`);
  console.log();
}

function parseArgs(argv: string[]) {
  const args = new Map<string, string>();

  for (const raw of argv) {
    const match = raw.match(/^--([^=]+)=(.*)$/);
    if (!match) continue;
    args.set(match[1]!, match[2]!);
  }

  const strategy = (args.get("strategy") ?? "zero_shot") as Strategy;
  const model = args.get("model") ?? "claude-haiku-4-5-20251001";

  return { strategy, model };
}

function assertStrategy(strategy: string): asserts strategy is Strategy {
  const allowed: Strategy[] = ["zero_shot", "few_shot", "cot"];
  if (!allowed.includes(strategy as Strategy)) {
    throw new Error(`Invalid --strategy=${strategy}. Allowed: ${allowed.join(", ")}`);
  }
}

const { strategy, model } = parseArgs(Bun.argv.slice(2));
assertStrategy(strategy);

if (!env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required (set it in apps/server/.env).");
}

if (!env.ANTHROPIC_API_KEY) {
  throw new Error("ANTHROPIC_API_KEY is required (set it in apps/server/.env).");
}

console.log("╔═══════════════════════════════════════════════════════════╗");
console.log("║           HEALOSBENCH Evaluation Harness                 ║");
console.log("╚═══════════════════════════════════════════════════════════╝");
console.log();
console.log(`Strategy: ${strategy}`);
console.log(`Model:    ${model}`);
console.log();

const result = await startRun({ strategy, model });

if (result.cached) {
  console.log("📦 Using cached result (run already completed)\n");
  const run = await getRun(result.runId);
  if (!run) {
    throw new Error(`Run ${result.runId} not found`);
  }

  formatMetadata(run);
  console.log("📈 Results");
  console.log("─────────────────────────────────\n");
  formatTable(run.run.summary as Record<string, unknown>);
} else {
  console.log(`🚀 Starting new run: ${result.runId}\n`);
  const run = await waitForCompletion(result.runId);

  formatMetadata(run);
  console.log("📈 Results");
  console.log("─────────────────────────────────\n");
  formatTable(run.run.summary as Record<string, unknown>);
}

console.log("\n✨ Evaluation complete!\n");
