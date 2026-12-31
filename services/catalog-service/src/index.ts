import { serve } from "@hono/node-server";
import { listenHost } from "@erlangshen/contracts/server";
import { createCatalogApp } from "./app.js";
import { CatalogStore } from "./store.js";

const port = Number(process.env.PORT ?? 8083);
const app = createCatalogApp(await CatalogStore.open());

serve({ fetch: app.fetch, port, hostname: listenHost() }, (info) => {
  console.log(`[catalog-service] listening on http://${info.address}:${info.port}`);
});
