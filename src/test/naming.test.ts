import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateId, isValidItemName, uniqueName, validateItemName } from '@/lib/naming.js'

const rules = { noun: 'skill', invalidMessage: 'invalid name' }

describe('naming', () => {
  describe('isValidItemName', () => {
    it('accepts letters, digits, hyphens and underscores', () => {
      assert.equal(isValidItemName('coder'), true)
      assert.equal(isValidItemName('My-skill_2'), true)
      assert.equal(isValidItemName('9lives'), true)
    })

    it('rejects spaces, leading separators and empty names', () => {
      assert.equal(isValidItemName('my skill'), false)
      assert.equal(isValidItemName('-x'), false)
      assert.equal(isValidItemName('_x'), false)
      assert.equal(isValidItemName(''), false)
    })
  })

  describe('uniqueName', () => {
    it('returns the base when free and suffixes otherwise', () => {
      assert.equal(uniqueName('new-server', []), 'new-server')
      assert.equal(uniqueName('new-server', ['new-server']), 'new-server-2')
      assert.equal(uniqueName('new-server', ['New-Server', 'new-server-2']), 'new-server-3')
    })
  })

  describe('generateId', () => {
    it('generates distinct ids', () => {
      assert.notEqual(generateId(), generateId())
    })
  })

  describe('validateItemName', () => {
    const others = [
      { id: 'a', name: 'Coder' },
      { id: 'b', name: 'writer' }
    ]

    it('accepts a free valid name', () => {
      assert.equal(validateItemName('planner', 'c', others, rules), null)
    })

    it('accepts the current name of the same item', () => {
      assert.equal(validateItemName('coder', 'a', others, rules), null)
    })

    it('reports an invalid name with the configured message', () => {
      assert.equal(validateItemName('my skill', 'c', others, rules), 'invalid name')
    })

    it('reports a case-insensitive duplicate using the noun', () => {
      assert.equal(validateItemName('CODER', 'c', others, rules), 'A skill named "CODER" already exists')
    })

    it('uses a custom validity rule when provided', () => {
      const strict = {
        ...rules,
        isValid: (name: string) => {
          return name.length > 3
        }
      }
      assert.equal(validateItemName('abc', 'c', others, strict), 'invalid name')
    })
  })
})
