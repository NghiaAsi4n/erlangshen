import { serve } from "@hono/node-server";
import { createCatalogApp } from "./app.js";

const port = Number(process.env.PORT ?? 8083);
const app = createCatalogApp();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[catalog-service] listening on http://0.0.0.0:${info.port}`);
});
