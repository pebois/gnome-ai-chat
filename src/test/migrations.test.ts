import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MIGRATIONS, migrationStatements, parseUserVersion } from '@/lib/db/migrations.js'
import { DEFAULT_SKILLS } from '@/lib/skills/index.js'
import { TOOL_GROUPS } from '@/lib/tools/groups.js'

const BUILTIN_TOOL_NAMES = TOOL_GROUPS.flatMap((group) => {
  return group.tools
})

describe('migrationStatements', () => {
  const migrations = [['A;'], ['B;', 'C;']]

  it('runs every migration on a fresh database', () => {
    assert.deepEqual(migrationStatements(0, migrations), ['A;', 'B;', 'C;', 'PRAGMA user_version = 2;'])
  })

  it('runs only the pending migrations', () => {
    assert.deepEqual(migrationStatements(1, migrations), ['B;', 'C;', 'PRAGMA user_version = 2;'])
  })

  it('does nothing when up to date', () => {
    assert.deepEqual(migrationStatements(2, migrations), [])
  })

  it('does nothing for a newer schema', () => {
    assert.deepEqual(migrationStatements(5, migrations), [])
  })

  it('targets the latest version by default', () => {
    const sqls = migrationStatements(0)
    assert.equal(sqls[sqls.length - 1], `PRAGMA user_version = ${MIGRATIONS.length};`)
  })

  it('adds the message command column', () => {
    assert.equal(migrationStatements(2)[0], 'ALTER TABLE messages ADD COLUMN command TEXT;')
  })

  it('adds the skill enabled and tools columns and backfills built-in tools', () => {
    const sqls = migrationStatements(3)
    assert.deepEqual(sqls.slice(0, 2), [
      'ALTER TABLE skills ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;',
      'ALTER TABLE skills ADD COLUMN tools TEXT;'
    ])
    const names = new Set(BUILTIN_TOOL_NAMES)
    for (const skill of DEFAULT_SKILLS.filter((s) => {
      return s.tools
    })) {
      const sql = sqls.find((s) => {
        return s.endsWith(`WHERE id = '${skill.id}';`)
      })
      const json = sql?.match(/SET tools = '(.*)' WHERE/)?.[1] ?? ''
      assert.deepEqual(JSON.parse(json), skill.tools)
      for (const name of skill.tools?.builtin ?? []) {
        assert.equal(names.has(name), true)
      }
    }
  })
})

describe('parseUserVersion', () => {
  it('reads the version from sqlite3 json output', () => {
    assert.equal(parseUserVersion('[{"user_version":3}]\n'), 3)
  })

  it('treats empty output as version 0', () => {
    assert.equal(parseUserVersion(''), 0)
  })
})
