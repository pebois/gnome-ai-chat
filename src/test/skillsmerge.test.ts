import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Skill } from '@/lib/db/types.js'
import {
  availableSkills,
  DEFAULT_SKILLS,
  describeSkillTools,
  isBuiltinSkill,
  isSkillAvailable,
  mergeBuiltinSkills,
  parseSkillTools,
  resetSkill,
  skillDiffersFromDefault,
  skillFromRow
} from '@/lib/skills/index.js'

function skill(partial: Partial<Skill> & { id: string }): Skill {
  return { name: partial.id, prompt: '', enabled: true, ...partial }
}

const defaults: Skill[] = [
  skill({ id: 'coder', name: 'Coder', prompt: 'code' }),
  skill({ id: 'memory', name: 'Memory', prompt: 'remember', tools: { builtin: ['read_graph', 'search_nodes'], mcp: [] } })
]

describe('parseSkillTools', () => {
  it('returns undefined for empty or invalid values', () => {
    assert.equal(parseSkillTools(null), undefined)
    assert.equal(parseSkillTools(''), undefined)
    assert.equal(parseSkillTools('not json'), undefined)
    assert.equal(parseSkillTools('null'), undefined)
  })

  it('keeps only string entries', () => {
    assert.deepEqual(parseSkillTools('{"builtin":["read_file",3],"mcp":"x"}'), { builtin: ['read_file'] })
    assert.deepEqual(parseSkillTools('{"mcp":["s1"]}'), { mcp: ['s1'] })
    assert.deepEqual(parseSkillTools('{"builtin":[],"mcp":[]}'), { builtin: [], mcp: [] })
    assert.equal(parseSkillTools('{}'), undefined)
  })
})

describe('skillFromRow', () => {
  it('maps database columns to a skill', () => {
    assert.deepEqual(
      skillFromRow({
        id: 'a',
        name: 'A',
        description: null,
        prompt: 'p',
        enabled: 0,
        tools: '{"builtin":[],"mcp":["s1"]}',
        embeddings: '[1,2]'
      }),
      {
        id: 'a',
        name: 'A',
        description: undefined,
        prompt: 'p',
        enabled: false,
        tools: { builtin: [], mcp: ['s1'] },
        embeddings: [1, 2]
      }
    )
  })

  it('treats a missing enabled column as enabled and missing tools as unrestricted', () => {
    const result = skillFromRow({ id: 'a', name: 'A', prompt: 'p' })
    assert.equal(result.enabled, true)
    assert.equal(result.tools, undefined)
  })
})

describe('mergeBuiltinSkills', () => {
  it('returns every default on an empty table', () => {
    const { added, skills } = mergeBuiltinSkills([], defaults)
    assert.deepEqual(
      skills.map((s) => {
        return s.id
      }),
      ['coder', 'memory']
    )
    assert.equal(added.length, 2)
    assert.notEqual(skills[0], defaults[0])
  })

  it('keeps edited rows and adds only the missing built-ins', () => {
    const edited = skill({ id: 'coder', name: 'Coder', prompt: 'my own prompt' })
    const custom = skill({ id: 'x1', name: 'Zed' })
    const { added, skills } = mergeBuiltinSkills([edited, custom], defaults)
    assert.ok(skills.includes(edited))
    assert.deepEqual(
      added.map((s) => {
        return s.id
      }),
      ['memory']
    )
    assert.deepEqual(
      skills.map((s) => {
        return s.name
      }),
      ['Coder', 'Memory', 'Zed']
    )
  })

  it('renames an added built-in whose name is already taken', () => {
    const custom = skill({ id: 'x1', name: 'memory' })
    const { added } = mergeBuiltinSkills([custom], defaults)
    assert.equal(
      added.find((s) => {
        return s.id === 'memory'
      })?.name,
      'Memory-2'
    )
  })

  it('adds nothing when every built-in exists', () => {
    assert.deepEqual(
      mergeBuiltinSkills(
        defaults.map((s) => {
          return { ...s }
        }),
        defaults
      ).added,
      []
    )
  })
})

describe('built-in detection and reset', () => {
  it('detects built-ins by id', () => {
    assert.equal(isBuiltinSkill('coder', defaults), true)
    assert.equal(isBuiltinSkill('x1', defaults), false)
    assert.equal(isBuiltinSkill('coder'), true)
  })

  it('reports differences in name, description, prompt and tools but not enabled', () => {
    assert.equal(skillDiffersFromDefault(skill({ id: 'coder', name: 'Coder', prompt: 'code' }), defaults), false)
    assert.equal(skillDiffersFromDefault(skill({ id: 'coder', name: 'Coder', prompt: 'code', enabled: false }), defaults), false)
    assert.equal(skillDiffersFromDefault(skill({ id: 'coder', name: 'Coder', prompt: 'other' }), defaults), true)
    assert.equal(
      skillDiffersFromDefault(skill({ id: 'coder', name: 'Coder', prompt: 'code', tools: { builtin: [], mcp: [] } }), defaults),
      true
    )
    assert.equal(
      skillDiffersFromDefault(
        skill({ id: 'memory', name: 'Memory', prompt: 'remember', tools: { builtin: ['search_nodes', 'read_graph'], mcp: [] } }),
        defaults
      ),
      false
    )
    assert.equal(
      skillDiffersFromDefault(
        skill({ id: 'memory', name: 'Memory', prompt: 'remember', tools: { builtin: ['read_graph', 'search_nodes'] } }),
        defaults
      ),
      true
    )
    assert.equal(skillDiffersFromDefault(skill({ id: 'x1' }), defaults), false)
  })

  it('resets a built-in in place, keeping enabled and dropping embeddings', () => {
    const edited = skill({ id: 'memory', name: 'Mem', prompt: 'x', enabled: false, embeddings: [1] })
    assert.equal(resetSkill(edited, defaults), true)
    assert.deepEqual(edited, {
      id: 'memory',
      name: 'Memory',
      description: undefined,
      prompt: 'remember',
      enabled: false,
      tools: { builtin: ['read_graph', 'search_nodes'], mcp: [] },
      embeddings: undefined
    })
    assert.notEqual(edited.tools, defaults[1].tools)
  })

  it('does not reset a custom skill', () => {
    assert.equal(resetSkill(skill({ id: 'x1' }), defaults), false)
  })

  it('ships built-ins that are enabled and unmodified', () => {
    for (const s of DEFAULT_SKILLS) {
      assert.equal(s.enabled, true)
      assert.equal(skillDiffersFromDefault(s), false)
    }
  })
})

describe('isSkillAvailable', () => {
  const servers = [
    { id: 's1', enabled: true },
    { id: 's2', enabled: false }
  ]
  const profile = { disabledSkills: ['detached'] }

  it('hides disabled skills and skills detached from the profile', () => {
    assert.equal(isSkillAvailable({ id: 'a', enabled: false }, profile, servers), false)
    assert.equal(isSkillAvailable({ id: 'detached', enabled: true }, profile, servers), false)
    assert.equal(isSkillAvailable({ id: 'detached', enabled: true }, { disabledSkills: [] }, servers), true)
  })

  it('keeps skills that follow the agent or declare built-in tools', () => {
    assert.equal(isSkillAvailable({ id: 'a', enabled: true }, profile, servers), true)
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { builtin: [], mcp: [] } }, profile, servers), true)
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { builtin: ['read_graph'], mcp: ['s2'] } }, profile, servers), true)
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { mcp: ['s2'] } }, profile, servers), true)
  })

  it('needs a connected server when a skill only declares servers', () => {
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { builtin: [], mcp: ['s1'] } }, profile, servers), true)
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { builtin: [], mcp: ['s2'] } }, profile, servers), false)
    assert.equal(isSkillAvailable({ id: 'a', enabled: true, tools: { builtin: [], mcp: ['gone'] } }, profile, servers), false)
  })

  it('filters a list down to the available skills', () => {
    const skills = [skill({ id: 'a' }), skill({ id: 'b', enabled: false }), skill({ id: 'detached' })]
    assert.deepEqual(
      availableSkills(skills, profile, servers).map((s) => {
        return s.id
      }),
      ['a']
    )
  })
})

describe('skill tool summaries', () => {
  it('describes the declared tools', () => {
    assert.equal(describeSkillTools(undefined), "Follows the agent's tools")
    assert.equal(describeSkillTools({}), "Follows the agent's tools")
    assert.equal(describeSkillTools({ builtin: [], mcp: [] }), 'No built-in tools · no MCP servers')
    assert.equal(describeSkillTools({ builtin: ['read_file'] }), "1 built-in tool · agent's MCP servers")
    assert.equal(describeSkillTools({ builtin: ['read_file', 'write_file'], mcp: ['s1'] }), '2 built-in tools · 1 MCP server')
    assert.equal(describeSkillTools({ mcp: ['s1', 's2'] }), "Agent's built-in tools · 2 MCP servers")
  })
})
