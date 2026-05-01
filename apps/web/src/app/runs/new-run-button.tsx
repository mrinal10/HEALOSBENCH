"use client";

import { useState } from "react";
import { env } from "@test-evals/env/web";

type Strategy = "zero_shot" | "few_shot" | "cot";

const COST_CAP_USD = 2.0; // Default budget cap in USD

// Estimate cost per case based on model and strategy
function estimateRunCost(model: string, strategy: Strategy, totalCases: number): number {
  // Average tokens per case (input + output)
  const avgInputTokens = strategy === "few_shot" ? 3500 : 1500; // Few-shot has examples
  const avgOutputTokens = 400;

  // Model pricing (per million tokens)
  const pricing = model.includes("sonnet")
    ? { input: 3.0, output: 15.0, cacheRead: 0.3, cacheWrite: 3.75 }
    : { input: 0.8, output: 4.0, cacheRead: 0.08, cacheWrite: 1.0 };

  // First case pays cache write, rest benefit from cache reads
  const firstCaseCost = (avgInputTokens * pricing.cacheWrite + avgOutputTokens * pricing.output) / 1_000_000;
  const subsequentCaseCost = (avgInputTokens * pricing.cacheRead + avgOutputTokens * pricing.output) / 1_000_000;

  return firstCaseCost + (totalCases - 1) * subsequentCaseCost;
}

export default function NewRunButton({ onRunCreated }: { onRunCreated: (runId: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [strategy, setStrategy] = useState<Strategy>("zero_shot");
  const [model, setModel] = useState("claude-haiku-4-5-20251001");
  const [showCostWarning, setShowCostWarning] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Check cost estimate
    const cost = estimateRunCost(model, strategy, 50);
    setEstimatedCost(cost);

    if (cost > COST_CAP_USD) {
      setShowCostWarning(true);
      return;
    }

    await createRun();
  };

  const createRun = async () => {
    setIsSubmitting(true);
    setShowCostWarning(false);

    try {
      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/v1/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strategy, model }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create run: ${response.statusText}`);
      }

      const data = await response.json();
      const runId = data.runId;

      setIsOpen(false);
      setStrategy("zero_shot");
      setModel("claude-haiku-4-5-20251001");
      onRunCreated(runId);
    } catch (error) {
      console.error("Error creating run:", error);
      alert("Failed to create run. Check console for details.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        New Run
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setIsOpen(false)}>
          <div
            className="w-full max-w-md rounded-xl border bg-background p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold">Create New Run</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Start a new evaluation run across all 50 cases.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="strategy" className="block text-sm font-medium">
                  Strategy
                </label>
                <select
                  id="strategy"
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as Strategy)}
                  className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  disabled={isSubmitting}
                >
                  <option value="zero_shot">Zero Shot</option>
                  <option value="few_shot">Few Shot</option>
                  <option value="cot">Chain of Thought (CoT)</option>
                </select>
              </div>

              <div>
                <label htmlFor="model" className="block text-sm font-medium">
                  Model
                </label>
                <select
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  disabled={isSubmitting}
                >
                  <option value="claude-haiku-4-5-20251001">Claude Haiku 4.5 (Recommended - Fast & Cheap)</option>
                  <option value="claude-sonnet-4-6">Claude Sonnet 4.6 (Most Capable)</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="flex-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Creating..." : "Start Run"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCostWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl border border-orange-500 bg-background p-6 shadow-lg">
            <h2 className="text-lg font-semibold text-orange-600">Cost Warning</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              The estimated cost for this run (${estimatedCost.toFixed(2)}) exceeds the recommended budget cap of ${COST_CAP_USD.toFixed(2)}.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              This may happen with Sonnet 4.6 or large evaluation sets. Do you want to proceed anyway?
            </p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => {
                  setShowCostWarning(false);
                  setIsOpen(false);
                }}
                className="flex-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={createRun}
                className="flex-1 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
              >
                Proceed Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}