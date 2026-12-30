import { serve } from "@hono/node-server";
import { createGatewayApp } from "./app.js";

const port = Number(process.env.PORT ?? 8080);
const app = createGatewayApp();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[api-gateway] listening on http://0.0.0.0:${info.port}`);
});
