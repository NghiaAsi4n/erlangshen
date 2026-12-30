import { describe, expect, it } from "vitest";
import { resolveUpstream } from "./app.js";

describe("api-gateway routing", () => {
  const upstreams = {
    auth: "http://auth:8081",
    license: "http://license:8082",
    catalog: "http://catalog:8083",
    ai: "http://ai:8084",
  };

  it("routes every domain prefix to the correct microservice", () => {
    expect(resolveUpstream("/auth/login", upstreams)).toBe(upstreams.auth);
    expect(resolveUpstream("/auth/desktop/authorize", upstreams)).toBe(upstreams.auth);
    expect(resolveUpstream("/auth/devices", upstreams)).toBe(upstreams.license);
    expect(resolveUpstream("/auth/subscription", upstreams)).toBe(upstreams.license);
    expect(resolveUpstream("/admin/devices/ban-hwid", upstreams)).toBe(upstreams.license);
    expect(resolveUpstream("/public/releases", upstreams)).toBe(upstreams.catalog);
    expect(resolveUpstream("/locale/detect", upstreams)).toBe(upstreams.catalog);
    expect(resolveUpstream("/ai/script/generate", upstreams)).toBe(upstreams.ai);
  });
});
