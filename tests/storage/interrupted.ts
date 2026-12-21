import { tmpdir } from 'node:os'
import { basename, dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Store } from '../../apps/api/store.ts'
import { consume } from './fixture.ts'

const [path, id, key] = process.argv.slice(2)
if (
  !path ||
  !id ||
  !key ||
  basename(path) !== 'demo.sqlite' ||
  dirname(dirname(path)) !== tmpdir() ||
  !basename(dirname(path)).startsWith('kucino-demo-')
) {
  throw new Error('Expected a disposable database')
}
const store = new Store(path, () => true)
store.complete('a', id, key, 2, consume)
// Force dirty pages to spill while a second transaction is uncommitted.
// This subprocess exits abruptly without running SQLite cleanup handlers.
const db = new DatabaseSync(path)
db.exec(`PRAGMA cache_size=1;
 BEGIN IMMEDIATE;
 UPDATE pantry_items SET quantity=100;
 WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<1024)
 INSERT INTO bookmarks SELECT 'a', 'draft' || i, 'v1', 1000 FROM n;`)
process.kill(process.pid, 'SIGKILL')
