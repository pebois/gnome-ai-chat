import assert from 'node:assert/strict'

export function assertClose(actual: number, expected: number, digits = 2): void {
  assert.ok(Math.abs(actual - expected) < 10 ** -digits / 2, `${actual} is not close to ${expected}`)
}
