import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  areToolsEnabled,
  formatToolTitle,
  isCommandAvailable,
  isGroupEnabled,
  isToolEnabled,
  setGroupEnabled,
  setToolEnabled,
  TOOL_GROUPS
} from '@/lib/tools/groups.js'

const BUILT_IN_TOOLS = [
  'add_observations',
  'calculate',
  'create_entities',
  'create_relations',
  'delete_entities',
  'delete_observations',
  'delete_relations',
  'fetch_rss_feed',
  'fetch_web_page',
  'get_app_details',
  'get_current_datetime',
  'get_system_info',
  'get_user_timezone',
  'launch_app',
  'launch_app_action',
  'list_directory',
  'list_installed_apps',
  'open_nodes',
  'read_file',
  'read_graph',
  'render_html',
  'roll_die',
  'run_shell_command',
  'search_files',
  'search_nodes',
  'search_vector_index',
  'web_search',
  'write_file'
]

function group(id: string) {
  return TOOL_GROUPS.find((g) => {
    return g.id === id
  })!
}

describe('tool groups', () => {
  it('covers every built-in tool but run_skill exactly once', () => {
    const names = TOOL_GROUPS.flatMap((g) => {
      return g.tools
    })
    assert.equal(new Set(names).size, names.length)
    assert.deepEqual([...names].sort(), BUILT_IN_TOOLS)
  })

  it('treats tools as enabled by default', () => {
    assert.equal(isToolEnabled({ disabledTools: [] }, 'calculate'), true)
  })

  it('turns a tool off and on without duplicates', () => {
    const settings = { disabledTools: [] as string[] }
    setToolEnabled(settings, 'calculate', false)
    setToolEnabled(settings, 'calculate', false)
    assert.deepEqual(settings.disabledTools, ['calculate'])
    assert.equal(isToolEnabled(settings, 'calculate'), false)
    setToolEnabled(settings, 'calculate', true)
    assert.deepEqual(settings.disabledTools, [])
  })

  it('turns a whole group off and on', () => {
    const settings = { disabledTools: ['web_search'] }
    const memory = group('memory')
    setGroupEnabled(settings, memory, false)
    assert.equal(isGroupEnabled(settings, memory), false)
    assert.equal(settings.disabledTools.length, memory.tools.length + 1)
    setGroupEnabled(settings, memory, true)
    assert.deepEqual(settings.disabledTools, ['web_search'])
  })

  it('keeps a group enabled while any of its tools is on', () => {
    const settings = { disabledTools: ['web_search', 'fetch_web_page'] }
    assert.equal(isGroupEnabled(settings, group('web')), true)
    setToolEnabled(settings, 'fetch_rss_feed', false)
    assert.equal(isGroupEnabled(settings, group('web')), false)
  })

  it('formats tool names as titles', () => {
    assert.equal(formatToolTitle('read_file'), 'Read File')
    assert.equal(formatToolTitle('get_current_datetime'), 'Get Current Datetime')
  })

  it('checks that every required tool is enabled', () => {
    const settings = { disabledTools: ['fetch_rss_feed'] }
    assert.equal(areToolsEnabled(settings, []), true)
    assert.equal(areToolsEnabled(settings, ['read_graph']), true)
    assert.equal(areToolsEnabled(settings, ['read_graph', 'fetch_rss_feed']), false)
  })

  it('hides commands whose required tools are turned off', () => {
    const settings = { disabledTools: ['read_graph'] }
    assert.equal(isCommandAvailable({}, settings), true)
    assert.equal(isCommandAvailable({ requiredTools: ['fetch_rss_feed'] }, settings), true)
    assert.equal(isCommandAvailable({ requiredTools: ['read_graph', 'search_nodes'] }, settings), false)
    assert.equal(isCommandAvailable({ visible: false }, settings), false)
  })
})
