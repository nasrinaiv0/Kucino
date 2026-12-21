import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtempDisposableSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { type TestContext, test } from 'node:test'
import { openDatabase } from '../../apps/api/storage/database.ts'
import { Store } from '../../apps/api/store.ts'
import { balances, consume, finish, now, ready, seed, setup, snapshot } from './fixture.ts'

function dbPath(t: TestContext) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'kucino-migrate-'))
  t.after(() => temp.remove())
  return join(temp.path, 'demo.sqlite')
}

function firstMigration(path: string) {
  const db = new DatabaseSync(path)
  const sql = readFileSync(new URL('../../db/migrations/001-sessions.sql', import.meta.url), 'utf8')
  db.exec(sql)
  db.prepare('INSERT INTO schema_migrations(version, checksum) VALUES(1, ?)').run(
    createHash('sha256').update(sql).digest('hex'),
  )
  db.exec(
    "INSERT INTO bookmarks(owner, recipe_id, version, saved_at) VALUES ('a', 'dish', 'v1', 1000), ('b', 'dish', 'v2', 2000)",
  )
  return db
}

function check(db: DatabaseSync) {
  assert.equal(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys, 1)
  assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 2)
  assert.equal(db.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.deepEqual(
    db
      .prepare('SELECT version FROM schema_migrations ORDER BY version')
      .all()
      .map((r) => r.version),
    [1, 2],
  )
}

test('fresh migration and reopen preserve one row per owner and recipe', (t) => {
  const path = dbPath(t)
  const db = openDatabase(path)
  check(db)
  db.exec("INSERT INTO bookmarks VALUES ('a', 'dish', 'v1', 1000)")
  assert.throws(() => db.exec("INSERT INTO bookmarks VALUES ('a', 'dish', 'v2', 2000)"), /UNIQUE/)
  db.close()
  const reopened = openDatabase(path)
  check(reopened)
  assert.equal(reopened.prepare('SELECT count(*) AS n FROM bookmarks').get()?.n, 1)
  reopened.close()
})

test('upgrade and restore the pre-upgrade backup into a different file with both users intact', async (t) => {
  const path = dbPath(t)
  const db = firstMigration(path)
  const copy = `${path}.backup`
  await backup(db, copy)
  db.close()
  for (const file of [path, copy]) {
    const restored = openDatabase(file)
    check(restored)
    assert.deepEqual(
      restored
        .prepare('SELECT owner,version FROM bookmarks ORDER BY owner')
        .all()
        .map((r) => [r.owner, r.version]),
      [
        ['a', 'v1'],
        ['b', 'v2'],
      ],
    )
    restored.exec("INSERT INTO pantry_items VALUES ('a','garlic','clove',6,1)")
    assert.throws(() => restored.exec('UPDATE pantry_items SET quantity=-1'), /CHECK/)
    restored.close()
  }
})

test('failed expansion rolls back all new objects, version changes and receipts', (t) => {
  const path = dbPath(t)
  const db = firstMigration(path)
  db.exec('CREATE TABLE inventory_movements(blocker INTEGER)')
  db.close()
  assert.throws(() => openDatabase(path))
  const before = new DatabaseSync(path, { readOnly: true })
  assert.equal(before.prepare('PRAGMA user_version').get()?.user_version, 1)
  assert.equal(before.prepare('SELECT count(*) AS n FROM schema_migrations').get()?.n, 1)
  assert.equal(before.prepare('SELECT count(*) AS n FROM bookmarks').get()?.n, 2)
  assert.equal(before.prepare("SELECT name FROM sqlite_schema WHERE name='pantry_items'").get(), undefined)
  before.close()
})

test('refuse unknown databases, future versions and mismatched migration checksums without writing', (t) => {
  for (const statement of [
    'CREATE TABLE unrelated(x TEXT)',
    'PRAGMA user_version=99',
    'UPDATE schema_migrations SET checksum=lower(hex(zeroblob(32)))',
  ]) {
    const path = dbPath(t)
    const db = statement.startsWith('CREATE') ? new DatabaseSync(path) : firstMigration(path)
    db.exec(statement)
    db.close()
    const before = readFileSync(path)
    assert.throws(() => openDatabase(path))
    assert.deepEqual(readFileSync(path), before)
  }
})

test('detect missing inventory guards even with a valid migration ledger', (t) => {
  const path = dbPath(t)
  const db = openDatabase(path)
  db.exec('DROP TRIGGER debit_stock')
  db.close()
  assert.throws(() => openDatabase(path))
})

test('restoring a committed backup keeps replay receipts, snapshots, active timers, stock and outbox IDs', async (t) => {
  const { store, db, path } = setup(t)
  seed(db)
  const id = ready(store)
  const key = randomUUID()
  const completed = store.complete('a', id, key, 2, consume)
  const active = store.start('b', randomUUID(), snapshot())
  store.event('b', active.id, randomUUID(), 1, {
    kind: 'timer_start',
    timerId: randomUUID(),
    stepId: 'prepare',
    durationMs: 10_000,
    elapsedMs: 1_000,
    label: 'Rice',
  })
  const copy = `${path}.restored`
  await backup(db, copy)
  const restored = new Store(
    copy,
    () => true,
    () => now + 4_000,
  )
  const inspection = openDatabase(copy)
  try {
    check(inspection)
    assert.deepEqual(restored.complete('a', id, key, 2, consume), completed)
    assert.deepEqual(restored.history('a'), store.history('a'))
    assert.deepEqual(restored.history('b'), [])
    assert.equal(restored.get('b', active.id).timers[0]?.remainingMs, 5000)
    assert.deepEqual(balances(inspection), [0, 0, 5, 12])
    for (const name of [
      'cooking_sessions',
      'cooking_history',
      'cooking_events',
      'inventory_movements',
      'outbox_events',
    ]) {
      const query = `SELECT * FROM ${name} ORDER BY rowid`
      assert.deepEqual(inspection.prepare(query).all(), db.prepare(query).all())
    }
  } finally {
    inspection.close()
    restored.close()
  }
})

test('database constraints reject cross-owner receipts and consumption without explicit consent', (t) => {
  const { db, store, path } = setup(t)
  seed(db)
  const id = ready(store)
  const secured = openDatabase(path)
  try {
    assert.throws(
      () =>
        secured
          .prepare("INSERT INTO cooking_events VALUES('b','event',?,? ,?,1,1)")
          .run(randomUUID(), id, '0'.repeat(64)),
      /FOREIGN KEY/,
    )
    store.complete('a', id, randomUUID(), 2, finish)
    assert.throws(
      () =>
        secured
          .prepare("INSERT INTO inventory_movements VALUES('a',?,?,'rice','rice','cup',-1,3)")
          .run(randomUUID(), id),
      /unconfirmed consumption/,
    )
    assert.deepEqual(balances(db), [2, 2, 5, 12])
    check(secured)
  } finally {
    secured.close()
  }
})

test('new local database files have owner-only permissions even under a permissive umask', (t) => {
  const path = dbPath(t)
  const old = process.umask(0o022)
  try {
    openDatabase(path).close()
  } finally {
    process.umask(old)
  }
  assert.equal(statSync(path).mode & 0o777, 0o600)
})

test('the local database path may not redirect to a symlink target', (t) => {
  const path = dbPath(t)
  const other = `${path}.other`
  writeFileSync(other, '')
  symlinkSync(other, path)
  assert.throws(() => openDatabase(path))
  assert.equal(statSync(other).size, 0)
})
