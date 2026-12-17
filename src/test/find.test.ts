import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findMessageMatches, findRanges, stepMatch, toByteRanges } from '@/lib/find.js'
import type { ChatMessage } from '@/lib/providers/index.js'

describe('findMessageMatches', () => {
  const messages: ChatMessage[] = [
    { role: 'user', content: 'Hello GNOME' },
    { role: 'assistant', content: 'Hi! gnome is great' },
    { role: 'tool', content: 'gnome tool output' },
    { role: 'assistant', content: 'Nothing here' }
  ]

  it('matches user and assistant messages case-insensitively', () => {
    assert.deepEqual(findMessageMatches(messages, 'Gnome'), [0, 1])
  })

  it('returns nothing for an empty query', () => {
    assert.deepEqual(findMessageMatches(messages, '  '), [])
  })
})

describe('stepMatch', () => {
  it('starts at the first or last match', () => {
    assert.equal(stepMatch(-1, 3, 1), 0)
    assert.equal(stepMatch(-1, 3, -1), 2)
  })

  it('wraps around', () => {
    assert.equal(stepMatch(2, 3, 1), 0)
    assert.equal(stepMatch(0, 3, -1), 2)
  })

  it('returns -1 without matches', () => {
    assert.equal(stepMatch(0, 0, 1), -1)
  })
})

describe('findRanges', () => {
  it('finds every occurrence case-insensitively', () => {
    assert.deepEqual(findRanges('Gnome and GNOME and gnome', 'gnome'), [
      { start: 0, end: 5 },
      { start: 10, end: 15 },
      { start: 20, end: 25 }
    ])
  })

  it('does not overlap occurrences', () => {
    assert.deepEqual(findRanges('aaa', 'aa'), [{ start: 0, end: 2 }])
  })

  it('returns nothing for an empty query', () => {
    assert.deepEqual(findRanges('text', '  '), [])
  })

  it('counts characters, not code units', () => {
    assert.deepEqual(findRanges('😀 Été été', 'été'), [
      { start: 2, end: 5 },
      { start: 6, end: 9 }
    ])
  })
})

describe('toByteRanges', () => {
  it('converts character offsets to UTF-8 byte offsets', () => {
    const text = '😀 Été été'
    assert.deepEqual(toByteRanges(text, findRanges(text, 'été')), [
      { start: 5, end: 10 },
      { start: 11, end: 16 }
    ])
  })
})
