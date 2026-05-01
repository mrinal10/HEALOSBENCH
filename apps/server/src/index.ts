import { env } from "@test-evals/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import { runsRoute } from "./routes/runs.route";

const app = new Hono();

app.use(logger());
app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.get("/", (c) => {
  return c.text("OK");
});
app.route("/api/v1/runs", runsRoute);

if (import.meta.main) {
  Bun.serve({
    port: env.PORT,
    fetch: app.fetch,
  });

  // eslint-disable-next-line no-console
  console.log(`server listening on http://localhost:${env.PORT}`);
}

export default app;
