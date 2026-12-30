import { serve } from "@hono/node-server";
import { createLicenseApp } from "./app.js";

const port = Number(process.env.PORT ?? 8082);
const app = createLicenseApp();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[license-service] listening on http://0.0.0.0:${info.port}`);
});
