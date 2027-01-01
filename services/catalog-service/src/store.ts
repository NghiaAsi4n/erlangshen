import crypto from "node:crypto";
import { openDb, type Db } from "@erlangshen/contracts/db";
import { requireSecret } from "@erlangshen/contracts/server";
import {
  BRAND_NAME,
  type ContactMessage,
  type FeedbackItem,
  type PublicSystemInfo,
  type ReleaseItem,
  type RoadmapItem,
} from "@erlangshen/contracts";

export type SystemConfig = Omit<PublicSystemInfo, "latest_release" | "server_time">;

/** Content is read and written whole, so it is stored as documents rather than columns. */
const DOCUMENT_TABLES = ["releases", "feedbacks", "contacts", "roadmap"] as const;

const MIGRATIONS = [
  `${DOCUMENT_TABLES.map(
    (t) => `CREATE TABLE ${t} (
     seq bigint GENERATED ALWAYS AS IDENTITY,
     id text PRIMARY KEY,
     doc jsonb NOT NULL
   );`,
  ).join("\n")}
   CREATE TABLE roadmap_votes (
     item_id text NOT NULL REFERENCES roadmap (id) ON DELETE CASCADE,
     voter_hash text NOT NULL,
     PRIMARY KEY (item_id, voter_hash)
   );
   CREATE TABLE system_config (
     only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
     doc jsonb NOT NULL
   );`,
];

const INITIAL_ROADMAP: RoadmapItem[] = [
  {
    id: "rm_01",
    code: "RM-01",
    quarter: "Q1 2027",
    title: "Multi-Track Timeline & Audio Ducking",
    summary: "Synchronize video cuts, original soundtrack, Vbee narration, and SFX across parallel tracks with automatic ducking.",
    status: "in_progress",
    progress_pct: 68,
    votes: 0,
    tags: ["Timeline", "FFmpeg", "Audio"],
  },
  {
    id: "rm_02",
    code: "RM-02",
    quarter: "Q1 2027",
    title: "4K 60fps Hardware Export (NVENC / VideoToolbox)",
    summary: "GPU-accelerated H.264/H.265 local rendering with automatic CPU fallback and real-time SSE progress streaming.",
    status: "in_progress",
    progress_pct: 55,
    votes: 0,
    tags: ["GPU", "Export", "Desktop"],
  },
  {
    id: "rm_03",
    code: "RM-03",
    quarter: "Q2 2027",
    title: "Local WhisperX Word-Level Alignment",
    summary: "On-device speech indexing with speaker diarization and frame-accurate subtitle burn-in (.srt / .ass).",
    status: "planned",
    progress_pct: 32,
    votes: 0,
    tags: ["ASR", "Local-First", "Subtitles"],
  },
  {
    id: "rm_04",
    code: "RM-04",
    quarter: "Q2 2027",
    title: "Linux Desktop Builds (.deb & AppImage)",
    summary: "Signed Ubuntu 22.04+ and Arch Linux builds with VA-API acceleration and auto-update support.",
    status: "planned",
    progress_pct: 24,
    votes: 0,
    tags: ["Linux", "Tauri v2"],
  },
  {
    id: "rm_05",
    code: "RM-05",
    quarter: "Q3 2027",
    title: "Live YouTube Chapter & Transcript Sync",
    summary: "Pull YouTube chapters and captions directly into .esproj timelines to accelerate long-form recaps.",
    status: "planned",
    progress_pct: 18,
    votes: 0,
    tags: ["YouTube", "Ingest"],
  },
  {
    id: "rm_06",
    code: "RM-06",
    quarter: "2027+",
    title: "Collaborative Team Studio Workspaces",
    summary: "Encrypted metadata sync of .esproj manifests, comments, and shared brand presets across Ultra team seats.",
    status: "planned",
    progress_pct: 10,
    votes: 0,
    tags: ["Teams", "Sync"],
  },
];

const INITIAL_CONFIG: SystemConfig = {
  site_name: BRAND_NAME,
  support_email: "support@erlangshen.app",
  registrations_enabled: true,
  desktop_login_enabled: true,
  feedback_enabled: true,
  maintenance_mode: false,
  min_desktop_version: "0.1.0",
  announcement: { enabled: false, variant: "info", text_en: "", text_vi: "", link_url: "/download" },
};

/** A stored config may come from an earlier version, with settings missing or since removed. */
function currentFields(doc: Partial<SystemConfig>): SystemConfig {
  const keys = Object.keys(INITIAL_CONFIG) as Array<keyof SystemConfig>;
  return Object.fromEntries(keys.map((k) => [k, doc[k] ?? INITIAL_CONFIG[k]])) as unknown as SystemConfig;
}

class Documents<T extends { id: string }> {
  constructor(
    private db: Db,
    private table: (typeof DOCUMENT_TABLES)[number],
  ) {}

  /** Oldest first. */
  async list(): Promise<T[]> {
    return (await this.db.query<{ doc: T }>(`SELECT doc FROM ${this.table} ORDER BY seq`)).map((r) => r.doc);
  }

  async get(id: string): Promise<T | undefined> {
    return (await this.db.query<{ doc: T }>(`SELECT doc FROM ${this.table} WHERE id = $1`, [id]))[0]?.doc;
  }

  async put(item: T): Promise<void> {
    await this.db.query(
      `INSERT INTO ${this.table} (id, doc) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO UPDATE SET doc = excluded.doc`,
      [item.id, JSON.stringify(item)],
    );
  }

  async delete(id: string): Promise<boolean> {
    return (await this.db.query(`DELETE FROM ${this.table} WHERE id = $1 RETURNING id`, [id])).length > 0;
  }
}

export class CatalogStore {
  readonly releases: Documents<ReleaseItem>;
  readonly feedbacks: Documents<FeedbackItem>;
  readonly contacts: Documents<ContactMessage>;

  private constructor(readonly db: Db) {
    this.releases = new Documents(db, "releases");
    this.feedbacks = new Documents(db, "feedbacks");
    this.contacts = new Documents(db, "contacts");
  }

  static async open(db?: Db): Promise<CatalogStore> {
    const store = new CatalogStore(db ?? (await openDb({ schema: "catalog_db", migrations: MIGRATIONS })));
    // The config row marks a seeded database, so deleted roadmap items do not come back
    const seeded = await store.db.query(
      "INSERT INTO system_config (doc) VALUES ($1::jsonb) ON CONFLICT DO NOTHING RETURNING 1",
      [JSON.stringify(INITIAL_CONFIG)],
    );
    if (seeded.length > 0) {
      const roadmap = new Documents<RoadmapItem>(store.db, "roadmap");
      for (const item of INITIAL_ROADMAP) await roadmap.put(item);
    }
    return store;
  }

  async getSystemConfig(): Promise<SystemConfig> {
    const [{ doc }] = await this.db.query<{ doc: SystemConfig }>("SELECT doc FROM system_config");
    return currentFields(doc);
  }

  async patchSystemConfig(patch: Partial<SystemConfig>): Promise<SystemConfig> {
    const rows = await this.db.query<{ doc: SystemConfig }>(
      "UPDATE system_config SET doc = doc || $1::jsonb RETURNING doc",
      [JSON.stringify(patch)],
    );
    return currentFields(rows[0].doc);
  }

  async clearLatestRelease(): Promise<void> {
    await this.db.query(`UPDATE releases SET doc = doc || '{"is_latest": false}'`);
  }

  async listRoadmap(id?: string): Promise<RoadmapItem[]> {
    const rows = await this.db.query<{ doc: RoadmapItem; votes: number }>(
      `SELECT doc, (SELECT count(*)::int FROM roadmap_votes v WHERE v.item_id = r.id) AS votes
       FROM roadmap r WHERE $1::text IS NULL OR id = $1 ORDER BY seq`,
      [id ?? null],
    );
    return rows.map((r) => ({ ...r.doc, votes: r.votes }));
  }

  async vote(id: string, voter: string): Promise<RoadmapItem | undefined> {
    // Voters can be IP addresses, so only a keyed hash is kept
    const voterHash = crypto.createHmac("sha256", requireSecret("JWT_SECRET")).update(voter).digest("hex");
    await this.db.query(
      `INSERT INTO roadmap_votes (item_id, voter_hash) SELECT id, $2 FROM roadmap WHERE id = $1 ON CONFLICT DO NOTHING`,
      [id, voterHash],
    );
    return (await this.listRoadmap(id))[0];
  }

  async attachmentBytes(): Promise<number> {
    const [{ n }] = await this.db.query<{ n: number }>(
      "SELECT coalesce(sum(length(doc->>'attachment_data_url')), 0)::int AS n FROM feedbacks",
    );
    return n;
  }
}
