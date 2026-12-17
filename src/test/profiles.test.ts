import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyProfile, normalizeAgents, setProfileItems } from '@/lib/agent/profiles.js'

describe('normalizeAgents', () => {
  it('attaches everything to both agents by default', () => {
    assert.deepEqual(normalizeAgents(undefined), { main: emptyProfile(), sub: emptyProfile() })
    assert.deepEqual(normalizeAgents('nope', 42), { main: emptyProfile(), sub: emptyProfile() })
  })

  it('carries the old list of turned-off tools over to both agents', () => {
    const agents = normalizeAgents(undefined, ['write_file', 'calculate', 3])
    assert.deepEqual(agents.main, { disabledTools: ['calculate', 'write_file'], disabledServers: [], disabledSkills: [] })
    assert.deepEqual(agents.sub, agents.main)
    assert.notEqual(agents.sub.disabledTools, agents.main.disabledTools)
  })

  it('prefers stored profiles over the old list', () => {
    const agents = normalizeAgents(
      { main: { disabledServers: ['s1', 's1'], disabledSkills: 'x' }, sub: { disabledTools: ['calculate'] } },
      ['write_file']
    )
    assert.deepEqual(agents.main, { disabledTools: [], disabledServers: ['s1'], disabledSkills: [] })
    assert.deepEqual(agents.sub, { disabledTools: ['calculate'], disabledServers: [], disabledSkills: [] })
  })

  it('fills a missing profile from the old list', () => {
    const agents = normalizeAgents({ main: { disabledTools: [] } }, ['write_file'])
    assert.deepEqual(agents.main.disabledTools, [])
    assert.deepEqual(agents.sub.disabledTools, ['write_file'])
  })
})

describe('setProfileItems', () => {
  it('detaches and reattaches items without duplicates', () => {
    assert.deepEqual(setProfileItems([], ['b', 'a', 'b'], false), ['a', 'b'])
    assert.deepEqual(setProfileItems(['a', 'b'], ['a'], true), ['b'])
    assert.deepEqual(setProfileItems(['a'], ['z'], true), ['a'])
  })
})
