import { serve } from "@hono/node-server";
import { listenHost } from "@erlangshen/contracts/server";
import { createLicenseApp } from "./app.js";
import { LicenseStore } from "./store.js";

const port = Number(process.env.PORT ?? 8082);
const app = createLicenseApp(await LicenseStore.open());

serve({ fetch: app.fetch, port, hostname: listenHost() }, (info) => {
  console.log(`[license-service] listening on http://${info.address}:${info.port}`);
});
