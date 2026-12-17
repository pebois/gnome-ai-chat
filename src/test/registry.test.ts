import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { OLLAMA_REGISTRY_URL } from '@/lib/constants.js'
import { isModelOutdated, normalizeDigest, parseModelReference, registryManifestUrl } from '@/lib/registry.js'

describe('registry', () => {
  describe('parseModelReference', () => {
    it('defaults the tag to latest', () => {
      assert.deepEqual(parseModelReference('gpt-oss'), { name: 'gpt-oss', tag: 'latest' })
    })

    it('splits name and tag', () => {
      assert.deepEqual(parseModelReference('qwen3:8b'), { name: 'qwen3', tag: '8b' })
    })

    it('splits on the last colon for namespaced models', () => {
      assert.deepEqual(parseModelReference('hf.co/user/repo:Q4_K_M'), { name: 'hf.co/user/repo', tag: 'Q4_K_M' })
    })

    it('treats an empty tag as latest', () => {
      assert.deepEqual(parseModelReference('gemma4:'), { name: 'gemma4', tag: 'latest' })
    })
  })

  describe('registryManifestUrl', () => {
    it('uses the library namespace for bare names', () => {
      assert.equal(registryManifestUrl('gpt-oss:latest'), `${OLLAMA_REGISTRY_URL}/v2/library/gpt-oss/manifests/latest`)
    })

    it('keeps explicit namespaces', () => {
      assert.equal(registryManifestUrl('hf.co/user/repo:Q4_K_M'), `${OLLAMA_REGISTRY_URL}/v2/hf.co/user/repo/manifests/Q4_K_M`)
    })
  })

  describe('normalizeDigest', () => {
    it('strips the sha256 prefix and lowercases', () => {
      assert.equal(normalizeDigest('sha256:ABC123'), 'abc123')
    })

    it('trims whitespace', () => {
      assert.equal(normalizeDigest('  abc123  '), 'abc123')
    })

    it('returns null for empty input', () => {
      assert.equal(normalizeDigest(''), null)
      assert.equal(normalizeDigest(null), null)
      assert.equal(normalizeDigest(undefined), null)
      assert.equal(normalizeDigest('sha256:'), null)
    })
  })

  describe('isModelOutdated', () => {
    it('is false when either digest is missing', () => {
      assert.equal(isModelOutdated(null, 'abc'), false)
      assert.equal(isModelOutdated('abc', undefined), false)
      assert.equal(isModelOutdated('', ''), false)
    })

    it('is false when digests match modulo prefix and case', () => {
      assert.equal(isModelOutdated('abc123', 'sha256:ABC123'), false)
    })

    it('is true when digests differ', () => {
      assert.equal(isModelOutdated('c6eb396dbd59', 'dc35e8d9c606'), true)
    })
  })
})
