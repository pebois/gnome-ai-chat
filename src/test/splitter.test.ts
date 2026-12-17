import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { RecursiveCharacterTextSplitter } from '@/lib/splitter.js'

describe('RecursiveCharacterTextSplitter', () => {
  it('splits text correctly with default settings', () => {
    const text = 'a'.repeat(2500)
    const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 200 })
    const chunks = splitter.splitText(text)
    assert.ok(chunks.length > 1)
    assert.ok(chunks[0].length <= 1000)
  })

  it('respects the chunk overlap', () => {
    const text = '1234567890'.repeat(100)
    const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 600, chunkOverlap: 100 })
    const chunks = splitter.splitText(text)

    assert.ok(chunks.length > 1)

    const chunk1 = chunks[0]
    const chunk2 = chunks[1]

    const overlapText = chunk1.slice(chunk1.length - 100)
    assert.equal(chunk2.startsWith(overlapText), true)
  })

  it('splits text with newlines appropriately', () => {
    const text = 'Line1\n\nLine2\n\nLine3\n\nLine4\n\nLine5'
    const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 10, chunkOverlap: 0 })
    const chunks = splitter.splitText(text)
    assert.ok(chunks.includes('Line1\n\n'))
    assert.ok(chunks.includes('Line2\n\n'))
    assert.ok(chunks.includes('Line3\n\n'))
  })

  it('handles empty string', () => {
    const splitter = new RecursiveCharacterTextSplitter()
    const chunks = splitter.splitText('')
    assert.deepEqual(chunks, [])
  })

  it('does not split if text is shorter than chunk size', () => {
    const text = 'Short text'
    const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 200 })
    const chunks = splitter.splitText(text)
    assert.deepEqual(chunks, ['Short text'])
  })
})
