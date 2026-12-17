import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isToolError, toolActivityDetail, toolActivityLabel } from '@/lib/tools/labels.js'

describe('tool activity labels', () => {
  it('uses a friendly label for built-in tools', () => {
    assert.equal(toolActivityLabel('fetch_web_page'), 'Reading web page')
  })

  it('labels a delegation with its task', () => {
    assert.equal(toolActivityLabel('run_skill'), 'Delegating to a skill')
    assert.equal(toolActivityDetail({ skill: 'Files', task: 'Find the config file' }), 'Find the config file')
  })

  it('uses the MCP label for MCP tools', () => {
    assert.equal(toolActivityLabel('mcp__github__search', 'GitHub: search'), 'Calling GitHub: search')
  })

  it('falls back to the tool name', () => {
    assert.equal(toolActivityLabel('unknown_tool'), 'Running unknown_tool')
  })

  it('picks the most useful argument as detail', () => {
    assert.equal(toolActivityDetail({ limit: 3, query: '  gnome   apps ' }), 'gnome apps')
    assert.equal(toolActivityDetail({ url: 'https://example.com' }), 'https://example.com')
    assert.equal(toolActivityDetail({ count: 2 }), '')
    assert.equal(toolActivityDetail(undefined), '')
  })

  it('truncates long details', () => {
    const detail = toolActivityDetail({ command: 'x'.repeat(100) })
    assert.equal(detail.length, 60)
    assert.equal(detail.endsWith('…'), true)
  })

  it('detects tool errors', () => {
    assert.equal(isToolError('Error: nope'), true)
    assert.equal(isToolError('Request failed: 404'), true)
    assert.equal(isToolError('All good'), false)
  })
})
