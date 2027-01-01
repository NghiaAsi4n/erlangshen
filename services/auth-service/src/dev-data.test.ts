import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { AuthStore } from "./store.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "erlangshen-dev-data-"));

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

it("creates DEV_DATA_DIR on first use and keeps the data", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("DEV_DATA_DIR", path.join(root, "missing", "postgres"));
  const first = await AuthStore.open();
  const user = await first.createUser({ email: "kept@example.com", password_hash: "x" });
  await first.db.close();

  const second = await AuthStore.open();
  expect((await second.findByEmail("kept@example.com"))?.id).toBe(user.id);
  await second.db.close();
});
