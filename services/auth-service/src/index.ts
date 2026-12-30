import { serve } from "@hono/node-server";
import { createAuthApp } from "./app.js";

const port = Number(process.env.PORT ?? 8081);
const app = createAuthApp();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[auth-service] listening on http://0.0.0.0:${info.port}`);
});
