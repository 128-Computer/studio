// SPDX-License-Identifier: AGPL-3.0-or-later
// Tables for the account function. Functions have no migrations, so the
// schema is created on first use. The SQL runs on MySQL (Spacefast) and
// SQLite (local and tests): no upserts, no CREATE INDEX IF NOT EXISTS, epoch
// milliseconds in BIGINT.

type Row = Record<string, unknown>
type Statement = {
  bind(...values: unknown[]): Statement
  all<T = Row>(): Promise<{results?: T[]}>
  first<T = Row>(column?: string): Promise<T | null>
  run(): Promise<unknown>
}
export type DB = {prepare(sql: string): Statement}

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    github_id BIGINT NOT NULL PRIMARY KEY,
    login VARCHAR(39) NOT NULL,
    name VARCHAR(255),
    avatar_url VARCHAR(500),
    email VARCHAR(320),
    email_opt_in INTEGER NOT NULL DEFAULT 0,
    consent_at BIGINT,
    created_at BIGINT NOT NULL,
    last_seen_at BIGINT NOT NULL,
    sign_ins INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    day VARCHAR(10) NOT NULL,
    name VARCHAR(40) NOT NULL,
    count BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (day, name)
  )`,
  `CREATE TABLE IF NOT EXISTS user_events (
    github_id BIGINT NOT NULL,
    name VARCHAR(40) NOT NULL,
    count BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (github_id, name)
  )`,
]
// Plain CREATE INDEX works on both; a second run fails with "exists", which is fine.
const INDEXES = [
  'CREATE INDEX users_created ON users (created_at)',
  'CREATE INDEX users_seen ON users (last_seen_at)',
]

const ready = new WeakMap<object, Promise<void>>()

export function ensureSchema(db: DB) {
  let p = ready.get(db)
  if (!p) {
    p = (async () => {
      for (const sql of TABLES) await db.prepare(sql).run()
      for (const sql of INDEXES) await db.prepare(sql).run().catch(() => {})
    })()
    p.catch(() => ready.delete(db))
    ready.set(db, p)
  }
  return p
}

export const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
export const rows = async <T = Row>(s: Statement) => (await s.all<T>()).results ?? []

// Adds one to a counter row, creating it when missing. Two first hits at
// once can race on the insert; the loser retries as an update.
export async function bump(db: DB, table: 'events' | 'user_events', key: [string, unknown], key2: [string, unknown], by = 1) {
  const where = `${key[0]} = ? AND ${key2[0]} = ?`
  const found = await db.prepare(`SELECT count FROM ${table} WHERE ${where}`).bind(key[1], key2[1]).first()
  const update = () => db.prepare(`UPDATE ${table} SET count = count + ? WHERE ${where}`).bind(by, key[1], key2[1]).run()
  if (found) return update()
  try { await db.prepare(`INSERT INTO ${table} (${key[0]}, ${key2[0]}, count) VALUES (?, ?, ?)`).bind(key[1], key2[1], by).run() }
  catch { await update() }
}
