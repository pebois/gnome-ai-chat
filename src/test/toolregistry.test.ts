import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { AgentProfile, PermissionCategory, PermissionTier } from '@/lib/db/types.js'
import {
  advertisedEntries,
  canRunInParallel,
  isEntryAllowed,
  isEntryEnabled,
  resolveToolTier,
  type ToolEntry,
  ToolRegistry
} from '@/lib/tools/registry.js'

function builtin(name: string, partial: Partial<ToolEntry> = {}): ToolEntry {
  return {
    name,
    source: { kind: 'builtin' },
    tool: { type: 'function', function: { name, parameters: {} } },
    handler: () => {
      return name
    },
    prompts: false,
    parallelSafe: false,
    ...partial
  }
}

function mcp(serverId: string, toolName: string, partial: Partial<ToolEntry> = {}): ToolEntry {
  return builtin(`mcp__${serverId}__${toolName}`, {
    source: { kind: 'mcp', serverId, serverName: serverId, toolName },
    category: 'mcp',
    prompts: true,
    ...partial
  })
}

function permissions(overrides: Partial<Record<PermissionCategory, PermissionTier>> = {}): Record<PermissionCategory, PermissionTier> {
  return { terminal: 'ask', files: 'ask', reads: 'ask', apps: 'ask', mcp: 'ask', ...overrides }
}

function profile(partial: Partial<AgentProfile> = {}): AgentProfile {
  return { disabledTools: [], disabledServers: [], disabledSkills: [], ...partial }
}

function names(entries: ToolEntry[]): string[] {
  return entries.map((entry) => {
    return entry.name
  })
}

describe('ToolRegistry', () => {
  it('lists built-in tools first, then MCP tools, and finds them by name', () => {
    const registry = new ToolRegistry()
    registry.setBuiltins([builtin('calculate')])
    registry.setMcp([mcp('fs', 'read')])
    assert.deepEqual(names(registry.list()), ['calculate', 'mcp__fs__read'])
    assert.equal(registry.get('mcp__fs__read')?.source.kind, 'mcp')
    assert.equal(registry.get('missing'), undefined)
  })

  it('replaces MCP entries without touching built-ins', () => {
    const registry = new ToolRegistry()
    registry.setBuiltins([builtin('calculate')])
    registry.setMcp([mcp('fs', 'read')])
    registry.setMcp([mcp('git', 'log')])
    assert.deepEqual(names(registry.list()), ['calculate', 'mcp__git__log'])
    registry.setMcp([])
    assert.deepEqual(names(registry.list()), ['calculate'])
  })

  it('keeps the first entry when names collide', () => {
    const registry = new ToolRegistry()
    registry.setBuiltins([builtin('calculate')])
    registry.setMcp([builtin('calculate', { parallelSafe: true })])
    assert.equal(registry.get('calculate')?.parallelSafe, false)
  })
})

describe('isEntryEnabled', () => {
  it('uses the per-server flag for MCP tools', () => {
    assert.equal(isEntryEnabled(builtin('read_file')), true)
    assert.equal(isEntryEnabled(mcp('fs', 'read')), true)
    assert.equal(isEntryEnabled(mcp('fs', 'read', { disabled: true })), false)
  })
})

describe('resolveToolTier', () => {
  it('returns null for tools without a permission category', () => {
    assert.equal(resolveToolTier(builtin('calculate'), { permissions: permissions() }), null)
  })

  it('reads the category tier from settings', () => {
    assert.equal(resolveToolTier(builtin('write_file', { category: 'files' }), { permissions: permissions({ files: 'deny' }) }), 'deny')
    assert.equal(resolveToolTier(mcp('fs', 'read'), { permissions: permissions({ mcp: 'auto-accept' }) }), 'auto-accept')
  })

  it('prefers the per-server override', () => {
    assert.equal(resolveToolTier(mcp('fs', 'read', { tier: 'deny' }), { permissions: permissions({ mcp: 'auto-accept' }) }), 'deny')
  })
})

describe('isEntryAllowed', () => {
  it('allows everything with an empty profile', () => {
    assert.equal(isEntryAllowed(builtin('read_file'), { profile: profile() }), true)
    assert.equal(isEntryAllowed(mcp('fs', 'read'), { profile: profile() }), true)
  })

  it('hides the tools and servers detached from the profile', () => {
    const access = { profile: profile({ disabledTools: ['write_file'], disabledServers: ['git'] }) }
    assert.equal(isEntryAllowed(builtin('read_file'), access), true)
    assert.equal(isEntryAllowed(builtin('write_file'), access), false)
    assert.equal(isEntryAllowed(mcp('fs', 'read'), access), true)
    assert.equal(isEntryAllowed(mcp('git', 'log'), access), false)
  })

  it('lets a custom list replace the profile', () => {
    const access = {
      profile: profile({ disabledTools: ['read_file'], disabledServers: ['fs'] }),
      custom: { builtin: ['read_file'], mcp: ['fs'] }
    }
    assert.equal(isEntryAllowed(builtin('read_file'), access), true)
    assert.equal(isEntryAllowed(builtin('write_file'), access), false)
    assert.equal(isEntryAllowed(mcp('fs', 'read'), access), true)
    assert.equal(isEntryAllowed(mcp('git', 'log'), access), false)
  })

  it('keeps the two custom lists independent', () => {
    const detached = profile({ disabledTools: ['write_file'], disabledServers: ['fs'] })
    assert.equal(isEntryAllowed(mcp('fs', 'read'), { profile: detached, custom: { builtin: ['read_file'] } }), false)
    assert.equal(isEntryAllowed(mcp('git', 'log'), { profile: detached, custom: { builtin: ['read_file'] } }), true)
    assert.equal(isEntryAllowed(builtin('write_file'), { profile: detached, custom: { mcp: ['fs'] } }), false)
    assert.equal(isEntryAllowed(builtin('read_file'), { profile: detached, custom: { mcp: ['fs'] } }), true)
    assert.equal(isEntryAllowed(mcp('fs', 'read'), { profile: profile(), custom: { mcp: [] } }), false)
  })
})

describe('advertisedEntries', () => {
  const entries = [
    builtin('calculate'),
    builtin('write_file', { category: 'files' }),
    mcp('fs', 'read'),
    mcp('fs', 'write', { disabled: true }),
    mcp('git', 'log', { tier: 'deny' })
  ]

  it('hides turned-off, detached and denied tools', () => {
    assert.deepEqual(names(advertisedEntries(entries, { permissions: permissions() }, { profile: profile() })), [
      'calculate',
      'write_file',
      'mcp__fs__read'
    ])
    assert.deepEqual(
      names(
        advertisedEntries(entries, { permissions: permissions({ files: 'deny' }) }, { profile: profile({ disabledTools: ['calculate'] }) })
      ),
      ['mcp__fs__read']
    )
    assert.deepEqual(names(advertisedEntries(entries, { permissions: permissions({ mcp: 'deny' }) }, { profile: profile() })), [
      'calculate',
      'write_file'
    ])
    assert.deepEqual(names(advertisedEntries(entries, { permissions: permissions() }, { profile: profile({ disabledServers: ['fs'] }) })), [
      'calculate',
      'write_file'
    ])
  })

  it('applies the custom list of a skill instead of the profile', () => {
    const detached = profile({ disabledTools: ['calculate'] })
    assert.deepEqual(
      names(advertisedEntries(entries, { permissions: permissions() }, { profile: detached, custom: { builtin: ['calculate'], mcp: [] } })),
      ['calculate']
    )
    assert.deepEqual(
      names(advertisedEntries(entries, { permissions: permissions() }, { profile: detached, custom: { builtin: ['calculate'] } })),
      ['calculate', 'mcp__fs__read']
    )
  })

  it('never offers an MCP tool turned off on its server', () => {
    assert.deepEqual(names(advertisedEntries(entries, { permissions: permissions() }, { profile: profile(), custom: { mcp: ['fs'] } })), [
      'calculate',
      'write_file',
      'mcp__fs__read'
    ])
  })
})

describe('canRunInParallel', () => {
  it('needs every tool to be known and parallel-safe', () => {
    const safe = builtin('calculate', { parallelSafe: true })
    assert.equal(canRunInParallel([safe, safe]), true)
    assert.equal(canRunInParallel([safe, builtin('write_file')]), false)
    assert.equal(canRunInParallel([safe, undefined]), false)
    assert.equal(canRunInParallel([safe, mcp('fs', 'read')]), false)
  })
})
