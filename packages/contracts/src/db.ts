import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { isDevMode } from "./server.js";

/**
 * PostgreSQL access shared by the Node services. Each service owns one schema.
 * Without DATABASE_URL, dev mode falls back to PGlite (PostgreSQL compiled to WebAssembly, in
 * process), so the same SQL runs without Docker. Outside dev mode a missing URL is an error.
 */

export interface Sql {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Sql {
  /** Runs `fn` in one transaction and rolls back if it throws. */
  tx<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface DbOptions {
  schema: string;
  /** Applied once each, in order. Append new entries; never edit one that has been released. */
  migrations: string[];
}

const TIMESTAMPTZ = 1184;
const toIso = (v: string) => new Date(v).toISOString();

export async function openDb(options: DbOptions): Promise<Db> {
  if (!/^[a-z_]+$/.test(options.schema)) throw new Error(`Invalid schema name: ${options.schema}`);
  const url = process.env.DATABASE_URL?.trim();
  if (!url && !isDevMode()) throw new Error("DATABASE_URL must be set (or set NODE_ENV=development for local work).");
  const db = url ? openPostgres(url, options.schema) : await openEmbedded(options.schema);
  try {
    await migrate(db, options);
  } catch (err) {
    await db.close();
    throw err;
  }
  return db;
}

function openPostgres(connectionString: string, schema: string): Db {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
    options: `-c search_path=${schema}`,
    types: {
      getTypeParser: ((oid: number, format?: "text" | "binary") =>
        oid === TIMESTAMPTZ && format !== "binary" ? toIso : pg.types.getTypeParser(oid, format)) as never,
    },
  });
  // An idle connection dropped by the server must not crash the process
  pool.on("error", (err) => console.error(`[db] idle connection lost: ${err.message}`));
  return {
    query: async (text, params) => (await pool.query(text, params)).rows,
    async tx(fn) {
      const client = await pool.connect();
      let failure: Error | undefined;
      try {
        await client.query("BEGIN");
        const result = await fn({ query: async (text, params) => (await client.query(text, params)).rows });
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch((e: Error) => (failure = e));
        throw err;
      } finally {
        client.release(failure);
      }
    },
    close: () => pool.end(),
  };
}

async function openEmbedded(schema: string): Promise<Db> {
  // Dev dependency of the workspace root; production images do not contain it
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.DEV_DATA_DIR?.trim();
  // PGlite creates only the last folder of the path
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const lite = await PGlite.create({
    dataDir: dir ? path.join(dir, schema) : undefined,
    parsers: { [TIMESTAMPTZ]: toIso },
  });
  await lite.exec(`SET search_path TO ${schema}`);
  return {
    query: async <T>(text: string, params?: unknown[]) => (await lite.query<T>(text, params)).rows,
    tx: (fn) =>
      lite.transaction((t) =>
        fn({ query: async <T>(text: string, params?: unknown[]) => (await t.query<T>(text, params)).rows }),
      ) as never,
    close: () => lite.close(),
  };
}

async function migrate(db: Db, { schema, migrations }: DbOptions): Promise<void> {
  await db.tx(async (sql) => {
    // Replicas starting together wait here instead of racing
    await sql.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`migrate:${schema}`]);
    // Checked first because CREATE SCHEMA needs a privilege that service accounts do not have
    const [existing] = await sql.query("SELECT 1 FROM pg_namespace WHERE nspname = $1", [schema]);
    if (!existing) await sql.query(`CREATE SCHEMA ${schema}`);
    await sql.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version int PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const [{ version }] = await sql.query<{ version: number }>(
      "SELECT coalesce(max(version), 0)::int AS version FROM schema_migrations",
    );
    if (version > migrations.length) {
      throw new Error(`${schema} is at migration ${version}, newer than this build (${migrations.length})`);
    }
    for (let i = version; i < migrations.length; i++) {
      for (const statement of migrations[i].split(/;\s*$/m)) {
        if (statement.trim()) await sql.query(statement);
      }
      await sql.query("INSERT INTO schema_migrations (version) VALUES ($1)", [i + 1]);
    }
  });
}
