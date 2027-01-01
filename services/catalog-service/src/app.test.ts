import jwt from "jsonwebtoken";
import { requireSecret } from "@erlangshen/contracts/server";
import { describe, expect, it } from "vitest";
import type { Db } from "@erlangshen/contracts/db";
import { createCatalogApp } from "./app.js";
import { CatalogStore } from "./store.js";

const bearer = (sub: string, role: "user" | "admin" = "user") =>
  `Bearer ${jwt.sign({ sub, role }, requireSecret("JWT_SECRET"))}`;

// Starting an embedded database takes seconds, so tests share one and begin from empty tables
let db: Db | undefined;
async function setup() {
  db ??= (await CatalogStore.open()).db;
  await db.query("TRUNCATE releases, feedbacks, contacts, roadmap, roadmap_votes, system_config");
  return createCatalogApp(await CatalogStore.open(db));
}

describe("catalog-service", () => {
  it("returns public system info, releases, locale, and accepts feedback", async () => {
    const app = await setup();

    const sysRes = await app.request("/public/system");
    expect(sysRes.status).toBe(200);
    const sys = (await sysRes.json()) as { site_name: string; latest_release: unknown };
    expect(sys.site_name).toBe("ERLANG SHEN");
    expect(sys.latest_release).toBeNull(); // nothing is announced until an admin publishes it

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
    const app = await setup();
    const spoof = { "x-user-id": "attacker", "x-user-role": "admin" };
    expect((await app.request("/admin/releases", { headers: spoof })).status).toBe(403);
    expect((await app.request("/admin/releases", { headers: { Authorization: bearer("usr_a", "admin") } })).status).toBe(200);
  });

  it("counts one roadmap vote per voter", async () => {
    const app = await setup();
    const vote = async (ip: string) => {
      const res = await app.request("/public/roadmap/rm_01/vote", { method: "POST", headers: { "x-forwarded-for": ip } });
      return ((await res.json()) as { item: { votes: number } }).item.votes;
    };
    const first = await vote("1.1.1.1");
    expect(await vote("1.1.1.1")).toBe(first);
    expect(await vote("2.2.2.2")).toBe(first + 1);
  });

  it("validates what admins publish", async () => {
    const app = await setup();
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
    const created = await app.request("/admin/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_a", "admin") },
      body: JSON.stringify({ ...release({}), is_latest: true }),
    });
    expect(created.status).toBe(201);
    const { release: published } = (await created.json()) as { release: { id: string } };
    const latest = async () =>
      ((await (await app.request("/public/system")).json()) as { latest_release: { id: string } | null }).latest_release?.id;
    expect(await latest()).toBe(published.id);
    for (const over of [
      { download_url: "javascript:alert(1)" },
      { download_url: "//evil.example/a.exe" },
      { download_url: "http://example.com/a.exe" },
      { sha256: "nope" },
      { filename: "a.exe & calc" },
    ]) {
      expect(await send("POST", "/admin/releases", release(over))).toBe(400);
    }
    expect(await send("PUT", "/admin/releases/" + published.id, { summary: "ok" })).toBe(200);
    expect(await send("PUT", "/admin/releases/" + published.id, { id: "other" })).toBe(400);
    expect(await send("PUT", "/admin/system-config", { maintenance_mode: true })).toBe(200);
    expect(await send("PUT", "/admin/system-config", { latest_release: {} })).toBe(400);

    // A config stored by an earlier version: a new setting gets its default, a removed one disappears
    await db!.query(`UPDATE system_config SET doc = (doc - 'feedback_enabled') || '{"default_ai_model": "x"}'`);
    const system = (await (await app.request("/public/system")).json()) as Record<string, unknown>;
    expect(system.feedback_enabled).toBe(true);
    expect(system).not.toHaveProperty("default_ai_model");

    // A second app on the same database sees what the first one wrote
    const other = createCatalogApp(await CatalogStore.open(db));
    expect(await (await other.request("/public/system")).json()).toMatchObject({
      maintenance_mode: true,
      latest_release: { id: published.id, summary: "ok" },
    });
  });
});
