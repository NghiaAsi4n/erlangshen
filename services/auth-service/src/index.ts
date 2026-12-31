import { serve } from "@hono/node-server";
import { listenHost } from "@erlangshen/contracts/server";
import { createAuthApp } from "./app.js";
import { AuthStore } from "./store.js";

const port = Number(process.env.PORT ?? 8081);
const app = createAuthApp(await AuthStore.open());

serve({ fetch: app.fetch, port, hostname: listenHost() }, (info) => {
  console.log(`[auth-service] listening on http://${info.address}:${info.port}`);
});
