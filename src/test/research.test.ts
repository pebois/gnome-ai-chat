import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertClose } from '@/test/support/assert-close.js'
import type { Passage } from '@/lib/agent/research.js'
import {
  buildReportPrompt,
  htmlToText,
  mapWithConcurrency,
  parseFollowUps,
  parsePlan,
  queryTerms,
  recentContext,
  RESEARCH_MAX_QUERIES,
  RESEARCH_PASSAGES_PER_PAGE,
  researchBudget,
  scorePassage,
  selectPassages
} from '@/lib/agent/research.js'

describe('htmlToText', () => {
  it('extracts the title and readable text', () => {
    const html = `<html><head><title>GNOME &amp; GTK</title><style>p{}</style></head>
      <body><nav>Menu</nav><header>Top</header><h1>Hello</h1><p>First <b>para</b>.</p><script>alert(1)</script>
      <ul><li>One</li><li>Two</li></ul><footer>Bottom</footer><!-- hidden --></body></html>`
    assert.deepEqual(htmlToText(html), { title: 'GNOME & GTK', text: 'Hello\nFirst para.\nOne\nTwo' })
  })
})

describe('plan parsing', () => {
  it('keeps distinct, non-empty queries up to the limit', () => {
    const json = JSON.stringify({ queries: ['a', ' a ', '', 'b', 'c', 'd', 'e', 42] })
    assert.deepEqual(parsePlan(json, 'q'), ['a', 'b', 'c', 'd'].slice(0, RESEARCH_MAX_QUERIES))
  })

  it('falls back to the question', () => {
    assert.deepEqual(parsePlan('not json', 'my question'), ['my question'])
    assert.deepEqual(parsePlan('{"queries": []}', 'my question'), ['my question'])
  })

  it('parses follow-ups', () => {
    assert.deepEqual(parseFollowUps('{"followUps": ["x", "y", "z"]}'), ['x', 'y'])
    assert.deepEqual(parseFollowUps('{}'), [])
  })
})

describe('passage scoring and selection', () => {
  it('drops stop words from query terms', () => {
    assert.deepEqual(queryTerms('What is the GNOME release schedule?'), ['gnome', 'release', 'schedule'])
  })

  it('scores by term overlap', () => {
    assertClose(scorePassage('GNOME release notes', ['gnome', 'release', 'schedule']), 2 / 3)
    assert.equal(scorePassage('anything', []), 0)
  })

  it('takes the best passages per page within the budget, in page order', () => {
    const passages: Passage[] = [
      { url: 'u1', title: 'One', text: 'a'.repeat(10) },
      { url: 'u1', title: 'One', text: 'b'.repeat(10) },
      { url: 'u2', title: 'Two', text: 'c'.repeat(10) },
      { url: 'u1', title: 'One', text: 'd'.repeat(10) },
      { url: 'u1', title: 'One', text: 'e'.repeat(10) },
      { url: 'u3', title: 'Three', text: 'f'.repeat(50) }
    ]
    const scores = [0.9, 0.1, 0.8, 0.7, 0.6, 0.95]
    const sources = selectPassages(passages, scores, 45)
    assert.deepEqual(
      sources.map((s) => {
        return s.url
      }),
      ['u1', 'u2']
    )
    assert.deepEqual(sources[0].passages, ['a'.repeat(10), 'd'.repeat(10), 'e'.repeat(10)])
    assert.ok(sources[0].passages.length <= RESEARCH_PASSAGES_PER_PAGE)
  })

  it('derives the budget from the context size', () => {
    assert.ok(researchBudget(4096) > 0)
    assert.equal(researchBudget(8192), researchBudget(4096) * 2)
  })
})

describe('buildReportPrompt', () => {
  const sources = [
    { url: 'https://a.org', title: 'A [draft]', passages: ['p1', 'p2'] },
    { url: 'https://b.org', title: '', passages: ['p3'] }
  ]

  it('numbers sources and asks for no Sources section when pages were read', () => {
    const prompt = buildReportPrompt('Why?', sources)
    assert.ok(prompt.includes('[1] A [draft] (https://a.org)\np1\n…\np2'))
    assert.ok(prompt.includes('[2] https://b.org (https://b.org)\np3'))
    assert.ok(prompt.includes('Do not add a sources or references list'))
    assert.ok(!prompt.includes('## Sources'))
  })

  it('asks for a Sources section when only snippets are available', () => {
    const prompt = buildReportPrompt('Why?', sources, true)
    assert.ok(prompt.includes('1. [A draft](https://a.org)\n2. [https://b.org](https://b.org)'))
    assert.ok(prompt.includes('## Sources'))
  })

  it('mentions when only snippets are available', () => {
    assert.ok(buildReportPrompt('Why?', [], true).includes('only search result snippets'))
  })
})

describe('mapWithConcurrency', () => {
  it('keeps order and limits parallelism', async () => {
    let running = 0
    let peak = 0
    const results = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (n) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((resolve) => {
        setTimeout(resolve, 5)
      })
      running--
      return n * 10
    })
    assert.deepEqual(results, [10, 20, 30, 40, 50])
    assert.equal(peak, 2)
  })
})

describe('recentContext', () => {
  it('summarizes the turns before the question', () => {
    const messages = [
      { role: 'user', content: 'Hi' },
      { role: 'tool', content: 'ignored' },
      { role: 'assistant', content: 'Hello   there' },
      { role: 'user', content: 'the question' }
    ]
    assert.equal(recentContext(messages), 'USER: Hi\nASSISTANT: Hello there')
  })
})
