import { serve } from "@hono/node-server";
import { listenHost } from "@erlangshen/contracts/server";
import { createCatalogApp } from "./app.js";

const port = Number(process.env.PORT ?? 8083);
const app = createCatalogApp();

serve({ fetch: app.fetch, port, hostname: listenHost() }, (info) => {
  console.log(`[catalog-service] listening on http://${info.address}:${info.port}`);
});
