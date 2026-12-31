import { serve } from "@hono/node-server";
import { listenHost } from "@erlangshen/contracts/server";
import { createGatewayApp } from "./app.js";

const port = Number(process.env.PORT ?? 8080);
const app = createGatewayApp();

serve({ fetch: app.fetch, port, hostname: listenHost() }, (info) => {
  console.log(`[api-gateway] listening on http://${info.address}:${info.port}`);
});
