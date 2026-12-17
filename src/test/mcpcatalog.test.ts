import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { catalogEntrySubtitle, createServerFromCatalog, MCP_CATALOG } from '@/lib/mcp/catalog.js'
import { isValidServerName, validateServer } from '@/lib/mcp/config.js'

describe('MCP catalog', () => {
  it('has unique, valid server names', () => {
    const names = MCP_CATALOG.map((e) => {
      return e.name
    })
    assert.equal(new Set(names).size, names.length)
    for (const name of names) {
      assert.equal(isValidServerName(name), true)
    }
  })

  it('only uses npx or public https endpoints', () => {
    for (const entry of MCP_CATALOG) {
      if (entry.transport === 'stdio') {
        assert.equal(entry.command, 'npx')
        assert.equal(entry.args?.('/home/u')[0], '-y')
      } else {
        assert.match(entry.url ?? '', /^https:\/\//)
      }
    }
  })

  it('creates valid, disabled servers', () => {
    for (const entry of MCP_CATALOG) {
      const server = createServerFromCatalog(entry, [], '/home/u')
      assert.equal(server.enabled, false)
      assert.equal(server.name, entry.name)
      assert.equal(validateServer(server, []), null)
    }
  })

  it('suffixes the name when it is already taken', () => {
    const entry = MCP_CATALOG.find((e) => {
      return e.name === 'memory'
    })!
    assert.equal(createServerFromCatalog(entry, ['memory'], '/home/u').name, 'memory-2')
  })

  it('passes the home folder to the filesystem server', () => {
    const entry = MCP_CATALOG.find((e) => {
      return e.name === 'filesystem'
    })!
    assert.deepEqual(createServerFromCatalog(entry, [], '/home/u').args, ['-y', '@modelcontextprotocol/server-filesystem', '/home/u'])
    assert.equal(catalogEntrySubtitle(entry, '/home/u'), 'npx -y @modelcontextprotocol/server-filesystem /home/u')
  })

  it('shows the URL for HTTP servers', () => {
    const entry = MCP_CATALOG.find((e) => {
      return e.name === 'deepwiki'
    })!
    assert.equal(catalogEntrySubtitle(entry, '/home/u'), 'https://mcp.deepwiki.com/mcp')
  })
})
