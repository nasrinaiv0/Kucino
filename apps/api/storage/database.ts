import { createHash } from 'node:crypto'
import { closeSync, lstatSync, openSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { StoreError } from './errors.ts'

const applicationId = 0x4b554331
const migrations = ['001-sessions.sql', '002-pantry.sql'].map((name) => {
  const sql = readFileSync(new URL(`../../../db/migrations/${name}`, import.meta.url), 'utf8')
  return { sql, checksum: createHash('sha256').update(sql).digest('hex') }
})

export function write<T>(db: DatabaseSync, apply: () => T): T {
  try {
    db.exec('BEGIN IMMEDIATE')
    const result = apply()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    if (error instanceof Error && 'errcode' in error) {
      // SQLite extended codes retain the primary error in the low byte.
      const code = Number(error.errcode) & 255
      if (code === 5 || code === 6) throw new StoreError(503, 'storage_busy')
      throw new StoreError(500, 'storage_failure')
    }
    throw error
  }
}

function schema(db: DatabaseSync) {
  return JSON.stringify(
    db
      .prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name")
      .all(),
  )
}

// Check the live DDL too. A missing stock trigger would otherwise look like a successful debit.
function referenceSchema() {
  const reference = new DatabaseSync(':memory:')
  try {
    for (const { sql } of migrations) reference.exec(sql)
    return schema(reference)
  } finally {
    reference.close()
  }
}
const expectedSchema = referenceSchema()

function migrate(db: DatabaseSync) {
  const current = Number(db.prepare('PRAGMA user_version').get()?.user_version)
  const app = db.prepare('PRAGMA application_id').get()?.application_id
  if (
    !Number.isSafeInteger(current) ||
    current < 0 ||
    current > migrations.length ||
    (current === 0 ? app !== 0 || schema(db) !== '[]' : app !== applicationId)
  ) {
    throw new Error('Unsupported cooking database')
  }
  const applied = current === 0 ? [] : db.prepare('SELECT * FROM schema_migrations ORDER BY version').all()
  if (
    applied.length !== current ||
    applied.some((row, i) => row.version !== i + 1 || row.checksum !== migrations[i]?.checksum)
  ) {
    throw new Error('Inconsistent cooking migration history')
  }
  for (const [index, migration] of migrations.entries()) {
    if (index < current) continue
    db.exec(migration.sql)
    db.prepare('INSERT INTO schema_migrations(version,checksum) VALUES(?,?)').run(
      index + 1,
      migration.checksum,
    )
  }
  if (
    db.prepare('PRAGMA user_version').get()?.user_version !== migrations.length ||
    db.prepare('PRAGMA application_id').get()?.application_id !== applicationId ||
    schema(db) !== expectedSchema ||
    db.prepare('PRAGMA foreign_key_check').get() ||
    db.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok'
  ) {
    throw new Error('Cooking database validation failed')
  }
}

export function openDatabase(path: string): DatabaseSync {
  // The server supplies a path under its private directory. Never chmod an
  // existing database, and never initialize a symlink's target as a new file.
  if (path !== ':memory:') {
    try {
      closeSync(openSync(path, 'wx', 0o600))
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST' && lstatSync(path).isFile()))
        throw error
    }
  }
  const db = new DatabaseSync(path, { timeout: 1500, enableForeignKeyConstraints: true })
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA recursive_triggers=ON; PRAGMA synchronous=FULL;')
    write(db, () => migrate(db))
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
