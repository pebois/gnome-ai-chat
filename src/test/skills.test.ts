import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applySkillMention, buildSkillPrompt, matchSkill, stripSkillMention } from '@/lib/skills/index.js'

describe('matchSkill', () => {
  const skills = [
    { name: 'Coder', prompt: 'coder prompt' },
    { name: 'code', prompt: 'code prompt' },
    { name: 'Writer', prompt: 'writer prompt' }
  ]

  it('matches a mention at the start of the message', () => {
    assert.equal(matchSkill('@Coder explain closures', skills)?.name, 'Coder')
  })

  it('matches case-insensitively', () => {
    assert.equal(matchSkill('@coder explain closures', skills)?.name, 'Coder')
    assert.equal(matchSkill('@WRITER draft a post', skills)?.name, 'Writer')
  })

  it('requires exact token equality, not prefix', () => {
    assert.equal(matchSkill('@coder review', skills)?.name, 'Coder')
    assert.equal(matchSkill('@code review', skills)?.name, 'code')
    assert.equal(matchSkill('@coders review', skills), undefined)
  })

  it('matches a mention with no trailing text', () => {
    assert.equal(matchSkill('@coder', skills)?.name, 'Coder')
  })

  it('matches on multi-line messages', () => {
    assert.equal(matchSkill('@coder\nexplain this', skills)?.name, 'Coder')
  })

  it('ignores mentions that are not at the start', () => {
    assert.equal(matchSkill('hey @coder help', skills), undefined)
    assert.equal(matchSkill(' @coder help', skills), undefined)
  })

  it('returns undefined for unknown names and plain text', () => {
    assert.equal(matchSkill('@unknown hello', skills), undefined)
    assert.equal(matchSkill('hello world', skills), undefined)
    assert.equal(matchSkill('@', skills), undefined)
    assert.equal(matchSkill('', skills), undefined)
  })

  it('returns undefined when there are no skills', () => {
    assert.equal(matchSkill('@coder hello', []), undefined)
  })
})

describe('stripSkillMention', () => {
  it('removes the leading mention and following whitespace', () => {
    assert.equal(stripSkillMention('@coder explain closures'), 'explain closures')
    assert.equal(stripSkillMention('@coder\nexplain this'), 'explain this')
  })

  it('returns an empty string for a bare mention', () => {
    assert.equal(stripSkillMention('@coder'), '')
  })

  it('leaves text without a leading mention intact', () => {
    assert.equal(stripSkillMention('hello @coder'), 'hello @coder')
  })
})

describe('buildSkillPrompt', () => {
  it('includes name, description and prompt', () => {
    const result = buildSkillPrompt({ name: 'Coder', description: 'Expert engineer', prompt: 'Be concise.' })
    assert.equal(result, '## Active Skill: Coder\n\n*Expert engineer*\n\nBe concise.')
  })

  it('omits the description block when absent', () => {
    const result = buildSkillPrompt({ name: 'Coder', prompt: 'Be concise.' })
    assert.equal(result, '## Active Skill: Coder\n\nBe concise.')
  })

  it('does not include the trigger-text note', () => {
    const result = buildSkillPrompt({ name: 'Coder', prompt: 'Be concise.' })
    assert.ok(!result.includes('activated'))
  })
})

describe('applySkillMention', () => {
  const skills = [{ name: 'Coder' }, { name: 'Writer' }, { name: 'Memory' }]

  it('adds a mention to plain text', () => {
    assert.equal(applySkillMention('hello', skills, 'Memory'), '@Memory hello')
  })

  it('replaces an existing skill mention', () => {
    assert.equal(applySkillMention('@Coder fix this', skills, 'Writer'), '@Writer fix this')
    assert.equal(applySkillMention('@coder fix this', skills, 'Writer'), '@Writer fix this')
  })

  it('removes the mention when no skill is chosen', () => {
    assert.equal(applySkillMention('@Coder fix this', skills, null), 'fix this')
  })

  it('keeps a leading mention that is not a skill', () => {
    assert.equal(applySkillMention('@john hi', skills, 'Coder'), '@Coder @john hi')
    assert.equal(applySkillMention('@john hi', skills, null), '@john hi')
  })

  it('handles empty text', () => {
    assert.equal(applySkillMention('', skills, 'Coder'), '@Coder ')
    assert.equal(applySkillMention('', skills, null), '')
  })
})
