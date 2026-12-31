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
      body: JSON.stringify({
        category: "feature",
        scope: "desktop",
        severity: "low",
        subject: "Timeline shortcuts",
        message: "Add J/K/L playback keys",
      }),
    });
    expect(fbRes.status).toBe(201);

    const cntRes = await app.request("/public/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Director Test",
        email: "dir@erlangshen.app",
        subject: "Enterprise licensing",
        message: "Interested in Ultra 10-seat license.",
        source: "contact",
      }),
    });
    expect(cntRes.status).toBe(201);

    const rmRes = await app.request("/public/roadmap");
    expect(rmRes.status).toBe(200);
    const rmJson = (await rmRes.json()) as { items: Array<{ id: string; votes: number }> };
    expect(rmJson.items.length).toBeGreaterThanOrEqual(4);
    const first = rmJson.items[0];
    const voteRes = await app.request(`/public/roadmap/${first.id}/vote`, { method: "POST" });
    expect(voteRes.status).toBe(200);
    const voted = (await voteRes.json()) as { item: { votes: number } };
    expect(voted.item.votes).toBe(first.votes + 1);
  });
});
