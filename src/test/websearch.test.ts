import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildDuckDuckGoUrl,
  buildWikipediaUrl,
  mergeResults,
  parseDuckDuckGoResults,
  parseWikipediaResults,
  stripHtml,
  wikipediaLanguage
} from '@/lib/tools/websearch.js'

describe('stripHtml', () => {
  it('removes tags and decodes entities', () => {
    assert.equal(stripHtml('A <span class="x">b</span> &amp; c&#039;s &#x263A; &quot;d&quot;'), 'A b & c\'s ☺ "d"')
  })
})

describe('wikipediaLanguage', () => {
  it('uses the first real locale', () => {
    assert.equal(wikipediaLanguage(['fr_FR.UTF-8', 'fr_FR', 'fr', 'C']), 'fr')
  })

  it('falls back to English', () => {
    assert.equal(wikipediaLanguage(['C', 'POSIX']), 'en')
    assert.equal(wikipediaLanguage([]), 'en')
  })
})

describe('Wikipedia results', () => {
  it('builds the API URL', () => {
    assert.equal(
      buildWikipediaUrl('fr', 'gnome shell', 3),
      'https://fr.wikipedia.org/w/api.php?action=query&list=search&format=json&utf8=1&srlimit=3&srsearch=gnome%20shell'
    )
  })

  it('maps search hits to article URLs', () => {
    const json = JSON.stringify({
      query: {
        search: [
          { title: 'Adwaita (design language)', snippet: 'migrated to <span class="searchmatch">libadwaita</span>' },
          { snippet: 'no title' }
        ]
      }
    })
    assert.deepEqual(parseWikipediaResults(json, 'en'), [
      {
        title: 'Adwaita (design language)',
        url: 'https://en.wikipedia.org/wiki/Adwaita_(design_language)',
        snippet: 'migrated to libadwaita'
      }
    ])
  })
})

describe('DuckDuckGo instant answers', () => {
  it('builds the API URL', () => {
    assert.equal(
      buildDuckDuckGoUrl('gnome desktop'),
      'https://api.duckduckgo.com/?q=gnome%20desktop&format=json&no_html=1&skip_disambig=1&no_redirect=1'
    )
  })

  it('keeps the abstract, official results and external topics', () => {
    const json = JSON.stringify({
      Heading: 'GNOME',
      AbstractText: 'GNOME is a desktop environment.',
      AbstractURL: 'https://en.wikipedia.org/wiki/GNOME',
      Results: [{ FirstURL: 'https://www.gnome.org/', Text: 'Official site' }],
      RelatedTopics: [
        { FirstURL: 'https://duckduckgo.com/GNOME_Foundation', Text: 'GNOME Foundation - a non-profit' },
        { Topics: [{ FirstURL: 'https://gtk.org/', Text: 'GTK - toolkit' }] }
      ]
    })
    assert.deepEqual(parseDuckDuckGoResults(json), [
      { title: 'GNOME', url: 'https://en.wikipedia.org/wiki/GNOME', snippet: 'GNOME is a desktop environment.' },
      { title: 'Official site', url: 'https://www.gnome.org/', snippet: 'Official site' },
      { title: 'GTK', url: 'https://gtk.org/', snippet: 'GTK - toolkit' }
    ])
  })

  it('returns nothing for an empty answer', () => {
    assert.deepEqual(parseDuckDuckGoResults(JSON.stringify({ Heading: '', RelatedTopics: [] })), [])
  })
})

describe('mergeResults', () => {
  it('drops duplicates across lists and limits the total', () => {
    const a = [{ title: 'A', url: 'https://x.org/a', snippet: '' }]
    const b = [
      { title: 'A again', url: 'http://x.org/a/', snippet: '' },
      { title: 'B', url: 'https://x.org/b', snippet: '' }
    ]
    assert.deepEqual(mergeResults([a, b]), [a[0], b[1]])
    assert.deepEqual(mergeResults([a, b], 1), [a[0]])
  })
})
