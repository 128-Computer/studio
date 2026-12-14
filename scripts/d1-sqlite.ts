// SPDX-License-Identifier: AGPL-3.0-or-later
// A D1-shaped database over Node's built-in SQLite, for running functions/
// locally (scripts/functions-dev.mjs) and in tests. Spacefast gives workers
// the same API backed by the Space's MySQL.
import {DatabaseSync} from 'node:sqlite'

type Value = string | number | bigint | null | Uint8Array
const value = (v: unknown): Value => {
  if (v === undefined) throw new TypeError('D1_TYPE_ERROR: undefined cannot be bound')
  if (typeof v === 'boolean') return v ? 1 : 0
  return v as Value
}

const plain = (row: unknown) => ({...(row as object)}) as Record<string, unknown>

export function d1(file = ':memory:') {
  const db = new DatabaseSync(file)
  const statement = (sql: string, args: Value[] = []) => ({
    bind: (...next: unknown[]) => statement(sql, next.map(value)),
    async all<T = Record<string, unknown>>() {
      const results = db.prepare(sql).all(...args).map(plain) as T[]
      return {results, success: true, meta: {duration: 0, rows_read: results.length, rows_written: 0}}
    },
    async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
      const found = db.prepare(sql).get(...args)
      if (!found) return null
      const row = plain(found)
      return (column ? row[column] ?? null : row) as T
    },
    async run() {
      const r = db.prepare(sql).run(...args)
      return {results: [], success: true, meta: {duration: 0, changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid), rows_written: Number(r.changes)}}
    },
    async raw() { return db.prepare(sql).all(...args).map(row => Object.values(row as object)) },
  })
  return {
    prepare: (sql: string) => statement(sql),
    async batch(list: ReturnType<typeof statement>[]) { const out = []; for (const s of list) out.push(await s.all()); return out },
    async exec(sql: string) { db.exec(sql); return {count: 1, duration: 0} },
    close: () => db.close(),
  }
}

export type D1Shim = ReturnType<typeof d1>
