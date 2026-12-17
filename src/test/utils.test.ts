import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertClose } from '@/test/support/assert-close.js'
import {
  convertMessageToTitle,
  convertSummaryToTitle,
  cosineSimilarity,
  formatDuration,
  formatModelName,
  formatRemainingTime,
  formatSize,
  getLanguageMetadata,
  messageDetails,
  selectDefaultModel
} from '@/lib/utils.js'

describe('utils', () => {
  describe('getLanguageMetadata', () => {
    it('maps common extensions correctly', () => {
      assert.deepEqual(getLanguageMetadata('ts'), { id: 'typescript', title: 'TypeScript' })
      assert.deepEqual(getLanguageMetadata('py'), { id: 'python', title: 'Python' })
      assert.deepEqual(getLanguageMetadata('rs'), { id: 'rust', title: 'Rust' })
    })

    it('handles special titles', () => {
      assert.deepEqual(getLanguageMetadata('c++'), { id: 'cpp', title: 'C++' })
      assert.deepEqual(getLanguageMetadata('c#'), { id: 'csharp', title: 'C#' })
    })

    it('handles fallbacks by capitalizing', () => {
      assert.deepEqual(getLanguageMetadata('customlang'), { id: 'customlang', title: 'Customlang' })
    })

    it('handles empty or null input', () => {
      assert.deepEqual(getLanguageMetadata(''), { id: 'text', title: 'Text' })
      assert.deepEqual(getLanguageMetadata(null as unknown as string), { id: 'text', title: 'Text' })
    })
  })

  describe('formatDuration', () => {
    it('formats milliseconds', () => {
      assert.equal(formatDuration(500.5), '500.5ms')
    })

    it('formats seconds', () => {
      assert.equal(formatDuration(5000), '5s')
    })

    it('formats minutes and seconds', () => {
      assert.equal(formatDuration(65000), '1m 5s')
    })

    it('formats exactly one minute', () => {
      assert.equal(formatDuration(60000), '1m 0s')
    })

    it('handles zero', () => {
      assert.equal(formatDuration(0), '0.0ms')
    })
  })

  describe('formatRemainingTime', () => {
    it('formats seconds', () => {
      assert.equal(formatRemainingTime(45), '45s')
      assert.equal(formatRemainingTime(59.4), '59s')
    })

    it('rounds seconds up to next minute if applicable', () => {
      assert.equal(formatRemainingTime(59.6), '1m 0s')
    })

    it('formats minutes and seconds', () => {
      assert.equal(formatRemainingTime(65), '1m 5s')
      assert.equal(formatRemainingTime(120), '2m 0s')
    })

    it('handles zero', () => {
      assert.equal(formatRemainingTime(0), '0s')
    })
  })

  describe('formatSize', () => {
    it('formats bytes', () => {
      assert.equal(formatSize(500), '500.00 B')
    })

    it('formats kilobytes', () => {
      assert.equal(formatSize(1024), '1.00 KB')
      assert.equal(formatSize(1536), '1.50 KB')
    })

    it('formats megabytes', () => {
      assert.equal(formatSize(1024 * 1024), '1.00 MB')
      assert.equal(formatSize(1024 * 1024 * 2.5), '2.50 MB')
    })

    it('formats gigabytes', () => {
      assert.equal(formatSize(1024 * 1024 * 1024), '1.00 GB')
      assert.equal(formatSize(1024 * 1024 * 1024 * 8.75), '8.75 GB')
    })

    it('formats terabytes', () => {
      assert.equal(formatSize(1024 * 1024 * 1024 * 1024), '1.00 TB')
    })

    it('handles zero', () => {
      assert.equal(formatSize(0), '0.00 B')
    })
  })

  describe('selectDefaultModel', () => {
    it('Empty array or missing array', () => {
      assert.equal(selectDefaultModel([]), 'gpt-oss:latest')
    })

    it('Handles undefined or null array', () => {
      assert.equal(selectDefaultModel(undefined as unknown as string[]), 'gpt-oss:latest')
      assert.equal(selectDefaultModel(null as unknown as string[]), 'gpt-oss:latest')
    })

    it('Default model is present', () => {
      assert.equal(selectDefaultModel(['some-model', 'gpt-oss:latest']), 'gpt-oss:latest')
    })

    it('Prefers non-embed model', () => {
      assert.equal(selectDefaultModel(['mxbai-embed-large', 'llama3']), 'llama3')
    })

    it('Picks the first non-embed model when default is absent', () => {
      assert.equal(selectDefaultModel(['mistral-embed', 'llama3', 'mistral']), 'llama3')
    })

    it('Falls back to first if all embed', () => {
      assert.equal(selectDefaultModel(['nomic-embed-text']), 'nomic-embed-text')
    })

    it('Default model match is case-insensitive', () => {
      assert.equal(selectDefaultModel(['GPT-OSS:LATEST']), 'gpt-oss:latest')
    })
  })

  describe('formatModelName', () => {
    it('Strips :latest from model name', () => {
      assert.equal(formatModelName('llama3:latest'), 'llama3')
    })

    it('Strips specific tag from model name', () => {
      assert.equal(formatModelName('llama3:8b'), 'llama3')
    })

    it('Handles strings with multiple colons', () => {
      assert.equal(formatModelName('my-registry:5000/model:latest'), 'my-registry')
    })

    it('Handles empty string', () => {
      assert.equal(formatModelName(''), '')
    })

    it('Handles model name without colon', () => {
      assert.equal(formatModelName('llama3'), 'llama3')
    })
  })

  describe('convertMessageToTitle', () => {
    it('returns the first line of a multiline message', () => {
      assert.equal(convertMessageToTitle('First line\nSecond line'), 'First line')
    })

    it('trims leading and trailing whitespace from the first line', () => {
      assert.equal(convertMessageToTitle('  Hello World  \nHow are you?'), 'Hello World')
    })

    it('handles a single line message', () => {
      assert.equal(convertMessageToTitle('Just a simple title'), 'Just a simple title')
    })

    it('handles an empty string', () => {
      assert.equal(convertMessageToTitle(''), '')
    })

    it('handles lines with only whitespace', () => {
      assert.equal(convertMessageToTitle('   \nSecond line'), 'Second line')
    })

    it('handles emojis and unicode safely', () => {
      assert.equal(convertMessageToTitle('👋 Hello World\nLine 2'), '👋 Hello World')
    })
  })

  describe('convertSummaryToTitle', () => {
    it('Combines emoji and title', () => {
      assert.equal(convertSummaryToTitle({ title: 'Hello World', emoji: '👋' }), '👋 Hello World')
    })

    it('Uses only the first emoji if multiple are provided', () => {
      assert.equal(convertSummaryToTitle({ title: 'Multiple Emojis', emoji: '👋🤖' }), '👋 Multiple Emojis')
    })

    it('Handles multi-byte emojis (surrogate pairs) correctly', () => {
      assert.equal(convertSummaryToTitle({ title: 'Robot', emoji: '🤖' }), '🤖 Robot')
    })

    it('Handles missing emoji gracefully', () => {
      assert.equal(convertSummaryToTitle({ title: 'No Emoji', emoji: '' }), 'No Emoji')
    })
  })

  describe('cosineSimilarity', () => {
    it('returns 1 for identical vectors', () => {
      assertClose(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1.0)
    })

    it('returns 0 for orthogonal vectors', () => {
      assertClose(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0.0)
    })

    it('returns -1 for opposite vectors', () => {
      assertClose(cosineSimilarity([1, 2, 3], [-1, -2, -3]), -1.0)
    })

    it('returns 0 for arrays of different lengths', () => {
      assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), 0)
    })

    it('returns 0 for empty arrays', () => {
      assert.equal(cosineSimilarity([], []), 0)
    })

    it('returns 0 for zero vectors', () => {
      assert.equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0)
      assert.equal(cosineSimilarity([1, 2, 3], [0, 0, 0]), 0)
    })

    it('calculates correct similarity for generic vectors', () => {
      assertClose(cosineSimilarity([1, 0, -1], [2, 8, 1]), 0.085125)
    })
  })

  describe('messageDetails', () => {
    it('lists model, speed, tokens and times for a reply', () => {
      const stats = { model: 'qwen3:8b', promptTokens: 100, outputTokens: 200, durationMs: 4200, evalDurationMs: 4000 }
      assert.deepEqual(messageDetails({ role: 'assistant', content: 'Hi', stats }), [
        { label: 'Model', value: 'qwen3' },
        { label: 'Speed', value: '50.0 tok/s' },
        { label: 'Output tokens', value: '200' },
        { label: 'Prompt tokens', value: '100' },
        { label: 'Generation time', value: '4.0 s' },
        { label: 'Total time', value: '4.2 s' }
      ])
    })

    it('skips missing values', () => {
      const stats = { model: 'llama3', promptTokens: 0, outputTokens: 0, durationMs: 0, evalDurationMs: 0 }
      assert.deepEqual(messageDetails({ role: 'assistant', content: 'Hi', stats }), [{ label: 'Model', value: 'llama3' }])
    })

    it('shows the command, and the prompt for prompt commands', () => {
      assert.deepEqual(messageDetails({ role: 'user', content: 'Why?', command: 'deepsearch' }), [
        { label: 'Command', value: '/deepsearch' }
      ])
      assert.deepEqual(messageDetails({ role: 'user', content: 'Use fetch_rss_feed', command: 'hn best' }), [
        { label: 'Command', value: '/hn best' },
        { label: 'Prompt', value: 'Use fetch_rss_feed' }
      ])
    })

    it('has nothing for a plain message', () => {
      assert.deepEqual(messageDetails({ role: 'user', content: 'Hello' }), [])
    })
  })
})
