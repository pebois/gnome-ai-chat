import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DEFAULT_SETTINGS, MCP_MAX_TOOL_NAME_LENGTH } from '@/lib/constants.js'
import type { McpServer } from '@/lib/db/types.js'
import {
  buildMcpToolName,
  commandLine,
  connectionKey,
  createServer,
  describeServerStatus,
  describeToolList,
  formatKeyValueLines,
  formatMcpPermissionBody,
  formatMcpToolLabel,
  isMcpToolName,
  isValidServerName,
  joinArgs,
  normalizeServer,
  parseKeyValueLines,
  parseMcpToolName,
  resolveMcpTier,
  sanitizeToolName,
  serverSubtitle,
  splitArgs,
  validateServer
} from '@/lib/mcp/config.js'
import {
  createNotification,
  createRequest,
  encodeMessage,
  formatRpcError,
  isNotification,
  isRequest,
  isResponse,
  mcpToolToOllamaTool,
  parseMessage,
  parseMessages,
  SseParser,
  toolResultToString
} from '@/lib/mcp/jsonrpc.js'

function server(overrides: Partial<McpServer> = {}): McpServer {
  return normalizeServer({ id: 'id-1', name: 'fs', command: 'npx', enabled: true, ...overrides })
}

describe('mcp config', () => {
  describe('splitArgs / joinArgs', () => {
    it('splits on whitespace', () => {
      assert.deepEqual(splitArgs('-y  @modelcontextprotocol/server-filesystem /tmp'), [
        '-y',
        '@modelcontextprotocol/server-filesystem',
        '/tmp'
      ])
    })

    it('honors single and double quotes', () => {
      assert.deepEqual(splitArgs(`--path "/home/me/My Files" --name 'a b'`), ['--path', '/home/me/My Files', '--name', 'a b'])
    })

    it('honors backslash escapes', () => {
      assert.deepEqual(splitArgs('a\\ b "say \\"hi\\""'), ['a b', 'say "hi"'])
    })

    it('returns an empty list for blank input', () => {
      assert.deepEqual(splitArgs(''), [])
      assert.deepEqual(splitArgs('   '), [])
    })

    it('keeps empty quoted tokens', () => {
      assert.deepEqual(splitArgs('a "" b'), ['a', '', 'b'])
    })

    it('round-trips through joinArgs', () => {
      const args = ['-y', 'pkg', '/home/me/My Files', 'say "hi"', '']
      assert.deepEqual(splitArgs(joinArgs(args)), args)
    })
  })

  describe('parseKeyValueLines / formatKeyValueLines', () => {
    it('parses KEY=VALUE per line', () => {
      assert.deepEqual(parseKeyValueLines('A=1\nB=two'), { A: '1', B: 'two' })
    })

    it('ignores blank lines and lines without =', () => {
      assert.deepEqual(parseKeyValueLines('\nA=1\nnot a pair\n  \n=novalue'), { A: '1' })
    })

    it('splits on the first = only and tolerates CRLF', () => {
      assert.deepEqual(parseKeyValueLines('TOKEN=a=b\r\nX= y'), { TOKEN: 'a=b', X: ' y' })
    })

    it('round-trips sorted keys', () => {
      const values = { B: '2', A: '1' }
      assert.equal(formatKeyValueLines(values), 'A=1\nB=2')
      assert.deepEqual(parseKeyValueLines(formatKeyValueLines(values)), values)
    })
  })

  describe('isValidServerName', () => {
    it('accepts simple names', () => {
      assert.equal(isValidServerName('fs'), true)
      assert.equal(isValidServerName('my-server_1'), true)
      assert.equal(isValidServerName('9lives'), true)
    })

    it('rejects spaces, leading dashes, double underscores and empty', () => {
      assert.equal(isValidServerName('my server'), false)
      assert.equal(isValidServerName('-x'), false)
      assert.equal(isValidServerName('a__b'), false)
      assert.equal(isValidServerName(''), false)
    })

    it('rejects a trailing underscore that would make tool names ambiguous', () => {
      assert.equal(isValidServerName('srv_'), false)
    })
  })

  describe('createServer', () => {
    it('creates a disabled stdio server with defaults', () => {
      const created = createServer(['new-server'])
      assert.equal(created.name, 'new-server-2')
      assert.equal(created.enabled, false)
      assert.equal(created.transport, 'stdio')
      assert.equal(created.permission, 'inherit')
      assert.equal(created.timeoutSec, 30)
      assert.notEqual(created.id, '')
    })
  })

  describe('normalizeServer', () => {
    it('fills every default from an id-only input', () => {
      assert.deepEqual(normalizeServer({ id: 'x' }), {
        id: 'x',
        name: '',
        enabled: false,
        transport: 'stdio',
        command: '',
        args: [],
        env: {},
        url: '',
        headers: {},
        permission: 'inherit',
        timeoutSec: 30,
        disabledTools: []
      })
    })

    it('preserves provided values and drops malformed ones', () => {
      const normalized = normalizeServer({
        id: 'x',
        name: 'remote',
        transport: 'http',
        url: 'https://example.com/mcp',
        headers: { Authorization: 'Bearer t' },
        args: ['a', 1 as unknown as string],
        env: { A: '1', B: 2 as unknown as string },
        permission: 'deny',
        timeoutSec: 7.9
      })
      assert.equal(normalized.transport, 'http')
      assert.deepEqual(normalized.headers, { Authorization: 'Bearer t' })
      assert.deepEqual(normalized.args, ['a'])
      assert.deepEqual(normalized.env, { A: '1' })
      assert.equal(normalized.permission, 'deny')
      assert.equal(normalized.timeoutSec, 7)
    })
  })

  describe('validateServer', () => {
    it('accepts valid stdio and http servers', () => {
      assert.equal(validateServer(server(), []), null)
      assert.equal(validateServer(server({ transport: 'http', url: 'http://localhost:8000/mcp' }), []), null)
    })

    it('rejects duplicate names case-insensitively', () => {
      assert.match(validateServer(server(), [server({ id: 'id-2', name: 'FS' })]) ?? '', /already exists/)
      assert.equal(validateServer(server(), [server({ id: 'id-1', name: 'FS' })]), null)
    })

    it('rejects a stdio server without command', () => {
      assert.match(validateServer(server({ command: '  ' }), []) ?? '', /command/)
    })

    it('accepts a full command line in the command field', () => {
      assert.equal(validateServer(server({ command: 'npx studio-mcp' }), []), null)
    })

    it('rejects an http server with a bad url', () => {
      assert.match(validateServer(server({ transport: 'http', url: 'ftp://x' }), []) ?? '', /URL/)
      assert.match(validateServer(server({ transport: 'http', url: '' }), []) ?? '', /URL/)
    })

    it('rejects invalid names', () => {
      assert.match(validateServer(server({ name: 'bad name' }), []) ?? '', /Server name/)
    })
  })

  describe('tool naming', () => {
    it('sanitizes tool names', () => {
      assert.equal(sanitizeToolName('get-weather.v2'), 'get_weather_v2')
    })

    it('builds and parses namespaced names', () => {
      const name = buildMcpToolName('fs', 'read-file')
      assert.equal(name, 'mcp__fs__read_file')
      assert.equal(isMcpToolName(name), true)
      assert.deepEqual(parseMcpToolName(name), { server: 'fs', tool: 'read_file' })
    })

    it('caps long names with a stable hash suffix', () => {
      const long = 'x'.repeat(80)
      const name = buildMcpToolName('fs', long)
      assert.equal(name.length, MCP_MAX_TOOL_NAME_LENGTH)
      assert.match(name, /^mcp__fs__x+_[0-9a-f]{8}$/)
      assert.equal(buildMcpToolName('fs', long), name)
      assert.notEqual(buildMcpToolName('fs', `${long}y`), name)
      assert.equal(buildMcpToolName('fs', 'short'), 'mcp__fs__short')
    })

    it('keeps tool-side underscores intact', () => {
      assert.deepEqual(parseMcpToolName('mcp__my-server__list__all'), { server: 'my-server', tool: 'list__all' })
    })

    it('returns null for non-mcp or malformed names', () => {
      assert.equal(isMcpToolName('read_file'), false)
      assert.equal(parseMcpToolName('read_file'), null)
      assert.equal(parseMcpToolName('mcp__fs'), null)
      assert.equal(parseMcpToolName('mcp__fs__'), null)
    })

    it('formats a single human label for a tool', () => {
      assert.equal(formatMcpToolLabel('fs', 'read_file'), 'fs · read_file')
    })

    it('describes tool counts and statuses consistently', () => {
      assert.equal(describeToolList(0), 'No tools')
      assert.equal(describeToolList(1), '1 tool')
      assert.equal(describeToolList(5), '5 tools')
      assert.equal(describeServerStatus(server(), { state: 'connected', toolCount: 1 }), 'Connected, 1 tool')
      assert.equal(describeServerStatus(server(), { state: 'connected', toolCount: 0 }), 'Connected, no tools')
      assert.equal(describeServerStatus(server({ enabled: false })), 'Disabled')
      assert.equal(describeServerStatus(server()), 'Not connected')
      assert.equal(describeServerStatus(server(), { state: 'error', error: 'boom', toolCount: 0 }), 'Error: boom')
    })
  })

  describe('commandLine', () => {
    it('splits the command field and appends arguments', () => {
      assert.deepEqual(commandLine(server({ command: 'npx studio-mcp', args: ['--port', '1'] })), ['npx', 'studio-mcp', '--port', '1'])
      assert.deepEqual(commandLine(server({ command: '"/opt/My Tools/server"' })), ['/opt/My Tools/server'])
      assert.deepEqual(commandLine(server({ command: '' })), [])
    })
  })

  describe('serverSubtitle / connectionKey', () => {
    it('describes the connection', () => {
      assert.equal(serverSubtitle(server({ args: ['-y', 'pkg'] })), 'npx -y pkg')
      assert.equal(serverSubtitle(server({ command: 'npx studio-mcp' })), 'npx studio-mcp')
      assert.equal(serverSubtitle(server({ transport: 'http', url: 'http://x/mcp' })), 'http://x/mcp')
      assert.equal(serverSubtitle(server({ command: '' })), 'No command')
    })

    it('ignores name and permission but tracks connection fields', () => {
      const base = server()
      assert.equal(connectionKey(base), connectionKey(server({ name: 'other', permission: 'deny' })))
      assert.notEqual(connectionKey(base), connectionKey(server({ args: ['x'] })))
      assert.notEqual(connectionKey(base), connectionKey(server({ enabled: false })))
    })
  })

  describe('resolveMcpTier', () => {
    it('inherits from settings and honors overrides', () => {
      const settings = { ...DEFAULT_SETTINGS, permissions: { ...DEFAULT_SETTINGS.permissions, mcp: 'auto-accept' as const } }
      assert.equal(resolveMcpTier(settings, server()), 'auto-accept')
      assert.equal(resolveMcpTier(settings, server({ permission: 'deny' })), 'deny')
      assert.equal(resolveMcpTier({ ...DEFAULT_SETTINGS, permissions: {} as typeof DEFAULT_SETTINGS.permissions }, server()), 'ask')
    })
  })

  describe('formatMcpPermissionBody', () => {
    it('pretty prints and truncates', () => {
      assert.equal(formatMcpPermissionBody({ path: '/tmp' }), '{\n  "path": "/tmp"\n}')
      const long = formatMcpPermissionBody({ text: 'x'.repeat(2000) }, 50)
      assert.equal(long.length, 51)
      assert.equal(long.endsWith('…'), true)
    })
  })
})

describe('mcp jsonrpc', () => {
  describe('encode / parse', () => {
    it('encodes with a trailing newline and round-trips', () => {
      const request = createRequest(1, 'tools/list', { cursor: 'abc' })
      const encoded = encodeMessage(request)
      assert.equal(encoded.endsWith('\n'), true)
      assert.equal(encoded.indexOf('\n'), encoded.length - 1)
      assert.deepEqual(parseMessage(encoded), request)
    })

    it('omits params when absent', () => {
      assert.deepEqual(createRequest(2, 'ping'), { jsonrpc: '2.0', id: 2, method: 'ping' })
      assert.deepEqual(createNotification('notifications/initialized'), { jsonrpc: '2.0', method: 'notifications/initialized' })
    })

    it('returns null for empty, invalid or non-jsonrpc input', () => {
      assert.equal(parseMessage(''), null)
      assert.equal(parseMessage('not json'), null)
      assert.equal(parseMessage('{"id":1}'), null)
    })

    it('classifies messages', () => {
      const request = parseMessage('{"jsonrpc":"2.0","id":1,"method":"ping"}')!
      const notification = parseMessage('{"jsonrpc":"2.0","method":"notifications/tools/list_changed"}')!
      const response = parseMessage('{"jsonrpc":"2.0","id":1,"result":{}}')!
      assert.equal(isRequest(request), true)
      assert.equal(isNotification(notification), true)
      assert.equal(isResponse(response), true)
      assert.equal(isResponse(request), false)
      assert.equal(isRequest(response), false)
    })

    it('parses single and batch bodies', () => {
      assert.equal(parseMessages('{"jsonrpc":"2.0","id":1,"result":{}}').length, 1)
      assert.equal(parseMessages('[{"jsonrpc":"2.0","id":1,"result":{}},{"jsonrpc":"2.0","method":"x"},{"nope":1}]').length, 2)
      assert.deepEqual(parseMessages(''), [])
    })
  })

  describe('SseParser', () => {
    it('emits data payloads per blank-line separated event', () => {
      const parser = new SseParser()
      assert.deepEqual(parser.push('event: message\ndata: {"a":1}\n\n'), ['{"a":1}'])
    })

    it('joins multi-line data and ignores comments and ids', () => {
      const parser = new SseParser()
      assert.deepEqual(parser.push(': keepalive\nid: 7\ndata: line1\ndata: line2\n\n'), ['line1\nline2'])
    })

    it('buffers partial chunks and tolerates CRLF', () => {
      const parser = new SseParser()
      assert.deepEqual(parser.push('data: {"a"'), [])
      assert.deepEqual(parser.push(':1}\r\n\r\ndata: x\r\n'), ['{"a":1}'])
      assert.deepEqual(parser.flush(), ['x'])
    })
  })

  describe('mcpToolToOllamaTool', () => {
    it('namespaces the name, prefixes the description and fills schema defaults', () => {
      const tool = mcpToolToOllamaTool('fs', {
        name: 'read-file',
        description: 'Read a file',
        inputSchema: { type: 'object', $schema: 'x', required: ['path'] }
      })
      assert.equal(tool.type, 'function')
      assert.equal(tool.function.name, 'mcp__fs__read_file')
      assert.equal(tool.function.description, '[fs] Read a file')
      assert.deepEqual(tool.function.parameters, { type: 'object', properties: {}, required: ['path'] })
    })

    it('generates a description when missing', () => {
      const tool = mcpToolToOllamaTool('fs', { name: 'ls' })
      assert.equal(tool.function.description, 'Tool "ls" from MCP server "fs"')
      assert.deepEqual(tool.function.parameters, { type: 'object', properties: {}, required: [] })
    })
  })

  describe('toolResultToString', () => {
    it('joins text blocks', () => {
      assert.equal(
        toolResultToString({
          content: [
            { type: 'text', text: 'a' },
            { type: 'text', text: 'b' }
          ]
        }),
        'a\nb'
      )
    })

    it('describes binary and resource content', () => {
      assert.equal(toolResultToString({ content: [{ type: 'image', data: 'AAAA', mimeType: 'image/png' }] }), '[image image/png, 3 bytes]')
      assert.equal(toolResultToString({ content: [{ type: 'resource', resource: { uri: 'file:///x', text: 'body' } }] }), 'body')
      assert.equal(toolResultToString({ content: [{ type: 'resource', resource: { uri: 'file:///x' } }] }), '[resource file:///x]')
      assert.equal(
        toolResultToString({ content: [{ type: 'resource_link', uri: 'file:///y', name: 'y' }] }),
        '[resource link file:///y (y)]'
      )
    })

    it('prefixes errors and handles empty content', () => {
      assert.equal(toolResultToString({ content: [{ type: 'text', text: 'boom' }], isError: true }), 'Error: boom')
      assert.equal(toolResultToString({ content: [{ type: 'text', text: 'Error: boom' }], isError: true }), 'Error: boom')
      assert.equal(toolResultToString({ content: [], structuredContent: { ok: true } }), '{\n  "ok": true\n}')
      assert.equal(toolResultToString({}), '(no content)')
    })

    it('truncates oversized results', () => {
      assert.equal(toolResultToString({ content: [{ type: 'text', text: 'abcdef' }] }, 4), 'abcd\n… [truncated, 2 more characters]')
      assert.equal(toolResultToString({ content: [{ type: 'text', text: 'abcd' }] }, 4), 'abcd')
    })
  })

  it('formats rpc errors', () => {
    assert.equal(formatRpcError({ code: -32601, message: 'Method not found' }), 'Error: MCP -32601: Method not found')
  })
})
