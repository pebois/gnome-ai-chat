import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  markdownLinesToPango,
  markdownToHtml,
  markdownToPango,
  pangoEscape,
  parseCodeBlock,
  parseMarkdownChunks,
  parseTable
} from '@/lib/parser.js'

describe('parser', () => {
  describe('pangoEscape', () => {
    it('escapes special XML characters', () => {
      assert.equal(pangoEscape('<b>'), '&lt;b&gt;')
      assert.equal(pangoEscape('"quote"'), '&quot;quote&quot;')
      assert.equal(pangoEscape("'single'"), '&#39;single&#39;')
      assert.equal(pangoEscape('A & B'), 'A &amp; B')
    })

    it('removes null characters', () => {
      assert.equal(pangoEscape('text\x00with\x00null'), 'textwithnull')
    })
  })

  describe('markdownToPango', () => {
    it('Normal text unchanged', () => {
      assert.equal(markdownToPango('Normal text'), 'Normal text')
    })

    it('Parses bold', () => {
      assert.equal(markdownToPango('**Bold Text**'), '<b>Bold Text</b>')
    })

    it('Parses Header 3', () => {
      assert.equal(markdownToPango('### Header 3'), '<span weight="bold">Header 3</span>')
    })

    it('Parses Header 4', () => {
      assert.equal(markdownToPango('#### Header 4'), '<span weight="bold">Header 4</span>')
    })

    it('Parses Header 5', () => {
      assert.equal(markdownToPango('##### Header 5'), '<span weight="bold">Header 5</span>')
    })

    it('Parses Header 2', () => {
      assert.equal(markdownToPango('## Header 2'), '<span weight="bold" size="large">Header 2</span>')
    })

    it('Parses Header 1', () => {
      assert.equal(markdownToPango('# Header 1'), '<span weight="bold" size="x-large">Header 1</span>')
    })

    it('Parses inline code', () => {
      assert.equal(markdownToPango('`Code`'), '<span font_family="monospace">Code</span>')
    })

    it('Parses code block', () => {
      assert.equal(markdownToPango('```\nBlock\n```'), '<span font_family="monospace" size="small">\nBlock\n</span>')
    })

    it('Escapes XML characters properly', () => {
      assert.equal(markdownToPango('Text with < and >'), 'Text with &lt; and &gt;')
    })

    it('Parses blockquotes', () => {
      assert.equal(markdownToPango('> This is a quote'), '<span alpha="70%"><i>▎ This is a quote</i></span>')
    })

    it('Parses strikethrough', () => {
      assert.equal(markdownToPango('~~strikethrough~~'), '<s>strikethrough</s>')
    })

    it('Parses italics', () => {
      assert.equal(markdownToPango('*italic text*'), '<i>italic text</i>')
    })

    it('Parses complex nested formatting', () => {
      const input = '**Bold** and *italic* with `code` and ~~strike~~'
      const expected = '<b>Bold</b> and <i>italic</i> with <span font_family="monospace">code</span> and <s>strike</s>'
      assert.equal(markdownToPango(input), expected)
    })

    it('Handles multiple blockquotes', () => {
      const input = '> Quote 1\n> Quote 2'
      const expected = '<span alpha="70%"><i>▎ Quote 1</i></span>\n<span alpha="70%"><i>▎ Quote 2</i></span>'
      assert.equal(markdownToPango(input), expected)
    })

    it('Parses bold and italic together (triple asterisks)', () => {
      assert.equal(markdownToPango('***Bold and Italic***'), '<b><i>Bold and Italic</i></b>')
    })

    it('Parses links', () => {
      assert.equal(markdownToPango('[text](https://example.com)'), '<a href="https://example.com">text</a>')
    })

    it('Adjacent italic spans both match', () => {
      assert.equal(markdownToPango('*foo* *bar*'), '<i>foo</i> <i>bar</i>')
    })

    it('No italic when asterisk is adjacent to a word character', () => {
      assert.equal(markdownToPango('word*text*'), 'word*text*')
    })

    it('Italic does not cross newlines', () => {
      assert.equal(markdownToPango('*foo\nbar*'), '*foo\nbar*')
    })

    it('Protects asterisks inside inline code from italic processing', () => {
      const input = '*italic* and `*not italic*`'
      const expected = '<i>italic</i> and <span font_family="monospace">*not italic*</span>'
      assert.equal(markdownToPango(input), expected)
    })

    it('Protects asterisks inside code blocks from italic processing', () => {
      const input = '```\n*not italic*\n```'
      const expected = '<span font_family="monospace" size="small">\n*not italic*\n</span>'
      assert.equal(markdownToPango(input), expected)
    })

    it('Handles empty string', () => {
      assert.equal(markdownToPango(''), '')
    })

    it('Ignores unclosed bold tags', () => {
      assert.equal(markdownToPango('**Unclosed bold text'), '**Unclosed bold text')
    })

    it('Handles escaped markdown syntax (literal asterisks)', () => {
      assert.equal(markdownToPango('\\*\\*literal asterisks\\*\\*'), '**literal asterisks**')
    })

    it('Handles nested bold and italic', () => {
      assert.equal(markdownToPango('**bold *italic* bold**'), '<b>bold <i>italic</i> bold</b>')
    })

    it('Renders horizontal rules as a dim line', () => {
      const rule = '<span alpha="35%">──────────</span>'
      assert.equal(markdownToPango('---\n***\n___\n- - -\n* * *\n_ _ _'), Array(6).fill(rule).join('\n'))
    })

    it('Renders bullet lists with indentation', () => {
      assert.equal(markdownToPango('- one\n* **two**\n  + three'), '• one\n• <b>two</b>\n  • three')
    })

    it('Keeps ordered list numbers', () => {
      assert.equal(markdownToPango('1. **Bold** item\n2) Two'), '1. <b>Bold</b> item\n2) Two')
    })

    it('Nests bold and italic closed by one run', () => {
      assert.equal(markdownToPango('**watch *logs***'), '<b>watch <i>logs</i></b>')
    })

    it('Leaves crossing emphasis literal instead of mis-nesting', () => {
      assert.equal(markdownToPango('~~a *b~~ c*'), '<s>a *b</s> c*')
    })

    it('Does not apply emphasis inside link URLs', () => {
      assert.equal(markdownToPango('[the docs](https://example.com/a_b*c*d)'), '<a href="https://example.com/a_b*c*d">the docs</a>')
    })

    it('Leaves spaced and intraword asterisks literal', () => {
      assert.equal(markdownToPango('5 * 3 = 15 and 2*4'), '5 * 3 = 15 and 2*4')
    })

    it('Keeps quote formatting balanced with inline emphasis', () => {
      assert.equal(markdownToPango('> **Note:** quoted *text*'), '<span alpha="70%"><i>▎ <b>Note:</b> quoted <i>text</i></i></span>')
    })

    it('Produces balanced markup for every streaming prefix', () => {
      const samples = [
        '## Setup **guide**\n\nUse `npm *run* build` then *check* the **output** of [the docs](https://example.com/a_b*c).\n\n* **Step one**: install *deps*\n* Step two: run `make` and **watch *logs***\n* Price is 5 * 3 = 15 and 2*4\n\n> **Note:** quoted *text*\n\n---\n\n~~old~~ ***new*** **a *b** c* & <tag>',
        '**bold *nested ~~strike~~* end** and *unclosed **mix'
      ]
      const balanced = (markup: string) => {
        const stack: string[] = []
        for (const [, closing, name] of markup.matchAll(/<(\/?)([a-z]+)[^>]*>/g)) {
          if (!closing) {
            stack.push(name)
          } else if (stack.pop() !== name) {
            return false
          }
        }
        return stack.length === 0
      }
      for (const sample of samples) {
        for (let n = 1; n <= sample.length; n++) {
          for (const line of markdownLinesToPango(sample.slice(0, n))) {
            assert.deepEqual([sample.slice(0, n), balanced(line.markup)], [sample.slice(0, n), true])
          }
        }
      }
    })

    it('Preserves newlines', () => {
      assert.equal(markdownToPango('Line 1\nLine 2'), 'Line 1\nLine 2')
    })
  })

  describe('parseCodeBlock', () => {
    it('parses a simple code block', () => {
      const input = '```typescript\nconst a = 1;\n```'
      const result = parseCodeBlock(input)
      assert.equal(result.language, 'typescript')
      assert.equal(result.code, 'const a = 1;')
    })

    it('handles code blocks without language', () => {
      const input = '```\nplain text\n```'
      const result = parseCodeBlock(input)
      assert.equal(result.language, '')
      assert.equal(result.code, 'plain text')
    })

    it('handles unclosed code blocks', () => {
      const input = '```js\nconsole.log("hi");'
      const result = parseCodeBlock(input)
      assert.equal(result.language, 'js')
      assert.equal(result.code, 'console.log("hi");')
    })
  })

  describe('parseTable', () => {
    it('parses a basic markdown table', () => {
      const input = '| Header 1 | Header 2 |\n| --- | --- |\n| Row 1 Col 1 | Row 1 Col 2 |\n| Row 2 Col 1 | Row 2 Col 2 |'
      const result = parseTable(input)
      assert.deepEqual(result.headers, ['Header 1', 'Header 2'])
      assert.deepEqual(result.rows, [
        ['Row 1 Col 1', 'Row 1 Col 2'],
        ['Row 2 Col 1', 'Row 2 Col 2']
      ])
    })

    it('normalizes row lengths to match headers', () => {
      const input = '| H1 | H2 |\n| --- | --- |\n| R1 |\n| R2 | C2 | C3 |'
      const result = parseTable(input)
      assert.deepEqual(result.headers, ['H1', 'H2'])
      assert.deepEqual(result.rows, [
        ['R1', ''],
        ['R2', 'C2']
      ])
    })
  })

  describe('parseMarkdownChunks', () => {
    it('splits text and code blocks', () => {
      const input = 'Intro text\n```js\ncode\n```\nOutro text'
      const chunks = parseMarkdownChunks(input)
      assert.equal(chunks.length, 3)
      assert.deepEqual(chunks[0], { type: 'text', content: 'Intro text' })
      assert.deepEqual(chunks[1], { type: 'code', content: '```js\ncode\n```' })
      assert.deepEqual(chunks[2], { type: 'text', content: 'Outro text' })
    })

    it('identifies tables', () => {
      const input = 'Text before\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\nText after'
      const chunks = parseMarkdownChunks(input)
      assert.equal(chunks.length, 3)
      assert.equal(chunks[1].type, 'table')
      assert.ok(chunks[1].content.includes('| A | B |'))
    })

    it('handles nested code blocks correctly', () => {
      const input = '````markdown\n```js\nconst x = 1;\n```\n````'
      const chunks = parseMarkdownChunks(input)
      assert.equal(chunks.length, 1)
      assert.equal(chunks[0].type, 'code')
      assert.equal(chunks[0].content, input)
    })
  })

  describe('markdownToHtml', () => {
    it('renders inline formatting with HTML tags', () => {
      assert.equal(markdownToHtml('**Bold** and *italic* and ~~gone~~'), '<p><strong>Bold</strong> and <em>italic</em> and <s>gone</s></p>')
    })

    it('renders bold italic combined', () => {
      assert.equal(markdownToHtml('***both***'), '<p><strong><em>both</em></strong></p>')
    })

    it('renders headings as strong', () => {
      assert.equal(markdownToHtml('## Title'), '<p><strong>Title</strong></p>')
    })

    it('renders blockquotes as em', () => {
      assert.equal(markdownToHtml('> quoted'), '<p><em>quoted</em></p>')
    })

    it('renders links', () => {
      assert.equal(markdownToHtml('[text](https://example.com)'), '<p><a href="https://example.com">text</a></p>')
    })

    it('renders inline code and protects it from formatting', () => {
      assert.equal(markdownToHtml('use `**not bold**` here'), '<p>use <code>**not bold**</code> here</p>')
    })

    it('converts line breaks to <br/>', () => {
      assert.equal(markdownToHtml('line one\nline two'), '<p>line one<br/>line two</p>')
    })

    it('renders fenced code blocks as pre/code with language class', () => {
      assert.equal(markdownToHtml('```js\nconst x = 1;\n```'), '<pre><code class="language-js">const x = 1;</code></pre>')
    })

    it('renders tables', () => {
      const html = markdownToHtml('| A | B |\n|---|---|\n| 1 | 2 |')
      assert.equal(html, '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>')
    })

    it('escapes HTML in text', () => {
      assert.equal(markdownToHtml('a < b & c'), '<p>a &lt; b &amp; c</p>')
    })
  })
})
