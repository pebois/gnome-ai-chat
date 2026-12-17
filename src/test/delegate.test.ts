import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildDelegateTool, buildSubAgentSystem, resolveDelegation, SUB_AGENT_INSTRUCTIONS } from '@/lib/agent/delegate.js'

const skills = [
  { name: 'Files', description: 'Searches indexed files', prompt: 'You search files.' },
  { name: 'writer', prompt: 'You write prose.' }
]

describe('buildDelegateTool', () => {
  const tool = buildDelegateTool(skills)

  it('keeps the run_skill name and requires a skill and a task', () => {
    assert.equal(tool.function.name, 'run_skill')
    assert.partialDeepStrictEqual(tool.function.parameters, { required: ['skill', 'task'] })
  })

  it('restricts the skill argument to the delegable names', () => {
    assert.partialDeepStrictEqual(tool.function.parameters, { properties: { skill: { enum: ['Files', 'writer'] } } })
  })

  it('lists names and descriptions but never the prompts', () => {
    assert.ok((tool.function.description ?? '').includes('- Files: Searches indexed files'))
    assert.ok((tool.function.description ?? '').includes('- writer'))
    assert.ok(!(tool.function.description ?? '').includes('You search files.'))
  })
})

describe('resolveDelegation', () => {
  it('finds the skill case-insensitively and tolerates a leading @', () => {
    assert.deepEqual(resolveDelegation({ skill: 'files', task: ' find x ' }, skills), { skill: skills[0], task: 'find x' })
    assert.deepEqual(resolveDelegation({ skill: '@Writer', task: 'draft' }, skills), { skill: skills[1], task: 'draft' })
  })

  it('reports an unknown skill with the valid names', () => {
    assert.deepEqual(resolveDelegation({ skill: 'coder', task: 'x' }, skills), {
      error: 'Error: Unknown skill "coder". Available skills: Files, writer.'
    })
    assert.deepEqual(resolveDelegation({ task: 'x' }, []), { error: 'Error: Unknown skill "". Available skills: none.' })
    assert.deepEqual(resolveDelegation({ skill: { name: 'Files' }, task: 'x' }, skills), {
      error: 'Error: Unknown skill "". Available skills: Files, writer.'
    })
  })

  it('rejects an empty task', () => {
    assert.deepEqual(resolveDelegation({ skill: 'Files', task: '  ' }, skills), {
      error: 'Error: The task is empty. Describe what the skill should do.'
    })
    assert.deepEqual(resolveDelegation({ skill: 'Files' }, skills), {
      error: 'Error: The task is empty. Describe what the skill should do.'
    })
  })
})

describe('buildSubAgentSystem', () => {
  it('joins the base prompt, the skill prompt and the sub-agent instructions', () => {
    assert.equal(
      buildSubAgentSystem('base', skills[0]),
      `base\n\n## Active Skill: Files\n\n*Searches indexed files*\n\nYou search files.\n\n${SUB_AGENT_INSTRUCTIONS}`
    )
  })

  it('skips an empty base prompt', () => {
    assert.equal(buildSubAgentSystem('', skills[1]), `## Active Skill: writer\n\nYou write prose.\n\n${SUB_AGENT_INSTRUCTIONS}`)
  })
})
