import { describe, expect, it } from "vitest";
import { createCatalogApp } from "./app.js";

describe("catalog-service", () => {
  it("returns public system info, releases, locale, and accepts feedback", async () => {
    const app = createCatalogApp();

    const sysRes = await app.request("/public/system");
    expect(sysRes.status).toBe(200);
    const sys = (await sysRes.json()) as { site_name: string; latest_release: { version: string } };
    expect(sys.site_name).toBe("ERLANG SHEN");
    expect(sys.latest_release.version).toBe("v0.1.0");

    const fbRes = await app.request("/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_demo_001" },
      body: JSON.stringify({ category: "feature", subject: "Timeline shortcuts", message: "Add J/K/L playback keys" }),
    });
    expect(fbRes.status).toBe(201);
  });
});
