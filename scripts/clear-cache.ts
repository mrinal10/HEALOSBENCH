import { db } from "@test-evals/db";
import { evalRun, evalCaseResult, evalAttemptTrace } from "@test-evals/db/schema/eval";

console.log("🗑️  Clearing all evaluation runs...");

await db.delete(evalAttemptTrace);
console.log("✅ Cleared attempt traces");

await db.delete(evalCaseResult);
console.log("✅ Cleared case results");

await db.delete(evalRun);
console.log("✅ Cleared runs");

console.log("\n✨ Cache cleared! All runs deleted.");
console.log("You can now run fresh evaluations with the fixed hallucination detection.\n");

process.exit(0);
