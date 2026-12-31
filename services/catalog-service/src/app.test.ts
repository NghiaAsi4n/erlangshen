import jwt from "jsonwebtoken";
import { requireSecret } from "@erlangshen/contracts/server";
import { describe, expect, it } from "vitest";
import { createCatalogApp } from "./app.js";

const bearer = (sub: string, role: "user" | "admin" = "user") =>
  `Bearer ${jwt.sign({ sub, role }, requireSecret("JWT_SECRET"))}`;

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
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_demo_001") },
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

  it("ignores identity headers sent by the client", async () => {
    const app = createCatalogApp();
    const spoof = { "x-user-id": "attacker", "x-user-role": "admin" };
    expect((await app.request("/admin/releases", { headers: spoof })).status).toBe(403);
    expect((await app.request("/admin/releases", { headers: { Authorization: bearer("usr_a", "admin") } })).status).toBe(200);
  });

  it("counts one roadmap vote per voter", async () => {
    const app = createCatalogApp();
    const vote = async (ip: string) => {
      const res = await app.request("/public/roadmap/rm_01/vote", { method: "POST", headers: { "x-forwarded-for": ip } });
      return ((await res.json()) as { item: { votes: number } }).item.votes;
    };
    const first = await vote("1.1.1.1");
    expect(await vote("1.1.1.1")).toBe(first);
    expect(await vote("2.2.2.2")).toBe(first + 1);
  });

  it("validates what admins publish", async () => {
    const app = createCatalogApp();
    const send = async (method: string, path: string, body: unknown) =>
      (
        await app.request(path, {
          method,
          headers: { "Content-Type": "application/json", Authorization: bearer("usr_a", "admin") },
          body: JSON.stringify(body),
        })
      ).status;
    const artifact = {
      platform: "windows",
      arch: "x64",
      filename: "setup.exe",
      download_url: "https://example.com/setup.exe",
      sha256: "a".repeat(64),
      size_label: "1 MB",
      verify_cmd: "certutil",
    };
    const release = (over: object) => ({ version: "v1", title: "Release", artifacts: [{ ...artifact, ...over }] });
    expect(await send("POST", "/admin/releases", release({}))).toBe(201);
    for (const over of [
      { download_url: "javascript:alert(1)" },
      { download_url: "//evil.example/a.exe" },
      { download_url: "http://example.com/a.exe" },
      { sha256: "nope" },
      { filename: "a.exe & calc" },
    ]) {
      expect(await send("POST", "/admin/releases", release(over))).toBe(400);
    }
    expect(await send("PUT", "/admin/releases/rel_erlangshen_010", { summary: "ok" })).toBe(200);
    expect(await send("PUT", "/admin/releases/rel_erlangshen_010", { id: "other" })).toBe(400);
    expect(await send("PUT", "/admin/system-config", { maintenance_mode: true })).toBe(200);
    expect(await send("PUT", "/admin/system-config", { latest_release: {} })).toBe(400);
  });
});
