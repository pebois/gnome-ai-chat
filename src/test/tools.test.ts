import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { handle_calculate, handle_roll_die } from '@/lib/tools/math.js'

describe('tools', () => {
  describe('math tool handlers', () => {
    it('roll_die with default parameters', () => {
      const result = handle_roll_die({})
      const value = parseInt(result)
      assert.ok(value >= 1)
      assert.ok(value <= 6)
    })

    it('roll_die handles invalid negative sides gracefully', () => {
      const result = handle_roll_die({ sides: -5 })
      assert.equal(typeof result, 'string')
      assert.ok(result.length > 0)
    })

    it('roll_die handles invalid string arguments gracefully', () => {
      const result = handle_roll_die({ sides: 'twenty' })
      assert.equal(result, 'NaN')
    })

    it('roll_die with custom sides', () => {
      const result = handle_roll_die({ sides: 20 })
      const value = parseInt(result)
      assert.ok(value >= 1)
      assert.ok(value <= 20)
    })

    it('roll_die with multiple dice', () => {
      const result = handle_roll_die({ sides: 6, count: 3 })
      const values = result.split(', ').map((v) => {
        return parseInt(v)
      })
      assert.equal(values.length, 3)
      values.forEach((v) => {
        assert.ok(v >= 1)
        assert.ok(v <= 6)
      })
    })

    it('calculate', () => {
      const result = handle_calculate({ left: 2, operator: '+', right: 3 })
      assert.equal(result, '5')
    })

    it('calculate handles division by zero', () => {
      const result = handle_calculate({ left: 10, operator: '/', right: 0 })
      assert.equal(result, 'Error: Division by zero')
    })
  })
})
