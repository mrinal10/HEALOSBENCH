import { Hono } from "hono";
import { z } from "zod";

import { getRun, getRunProgress, listRuns, resumeRun, startRun } from "../services/run.service";
import { getActiveLearningHints } from "../services/active-learning.service";
import { getPromptDiff } from "../services/prompt-diff.service";

const createRunSchema = z.object({
  strategy: z.enum(["zero_shot", "few_shot", "cot"]),
  model: z.string().min(1).default("claude-haiku-4-5-20251001"),
  force: z.boolean().optional(),
});

export const runsRoute = new Hono();

runsRoute.get("/", async (c) => {
  const runs = await listRuns();
  return c.json({ runs });
});

runsRoute.get("/active-learning", async (c) => {
  const hints = await getActiveLearningHints();
  return c.json({ hints });
});

runsRoute.get("/compare/:left/:right", async (c) => {
  const left = await getRun(c.req.param("left"));
  const right = await getRun(c.req.param("right"));
  if (!left || !right) return c.json({ error: "not_found" }, 404);
  return c.json({
    left: left.run,
    right: right.run,
    summaryDelta: {
      aggregateF1:
        Number((right.run.summary as Record<string, number>).aggregateF1 ?? 0) -
        Number((left.run.summary as Record<string, number>).aggregateF1 ?? 0),
    },
  });
});

runsRoute.get("/prompt-diff/:baseline/:comparison", async (c) => {
  const diff = await getPromptDiff(c.req.param("baseline"), c.req.param("comparison"));
  if (!diff) return c.json({ error: "not_found" }, 404);
  return c.json(diff);
});

runsRoute.get("/:id", async (c) => {
  const run = await getRun(c.req.param("id"));
  if (!run) return c.json({ error: "not_found" }, 404);
  return c.json(run);
});

runsRoute.get("/:id/events", async (c) => {
  const runId = c.req.param("id");
  const initial = await getRunProgress(runId);
  if (!initial) return c.json({ error: "not_found" }, 404);

  let interval: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let previousSnapshot = "";

      const emit = async () => {
        const snapshot = await getRunProgress(runId);
        if (!snapshot) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "not_found" })}\n\n`));
          controller.close();
          if (interval) clearInterval(interval);
          return;
        }

        const serialized = JSON.stringify(snapshot);
        if (serialized !== previousSnapshot) {
          previousSnapshot = serialized;
          controller.enqueue(encoder.encode(`event: progress\ndata: ${serialized}\n\n`));
        }

        if (snapshot.status === "completed" || snapshot.status === "failed") {
          controller.enqueue(encoder.encode(`event: done\ndata: ${serialized}\n\n`));
          controller.close();
          if (interval) clearInterval(interval);
        }
      };

      void emit();
      interval = setInterval(() => {
        void emit();
      }, 1000);
    },
    cancel() {
      if (interval) clearInterval(interval);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});

runsRoute.post("/", async (c) => {
  const json = await c.req.json();
  const parsed = createRunSchema.parse(json);
  const result = await startRun(parsed);
  return c.json(result);
});

runsRoute.post("/:id/resume", async (c) => {
  const result = await resumeRun(c.req.param("id"));
  return c.json(result);
});
