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
      expect(pangoEscape('<b>')).toBe('&lt;b&gt;')
      expect(pangoEscape('"quote"')).toBe('&quot;quote&quot;')
      expect(pangoEscape("'single'")).toBe('&#39;single&#39;')
      expect(pangoEscape('A & B')).toBe('A &amp; B')
    })

    it('removes null characters', () => {
      expect(pangoEscape('text\x00with\x00null')).toBe('textwithnull')
    })
  })

  describe('markdownToPango', () => {
    it('Normal text unchanged', () => {
      expect(markdownToPango('Normal text')).toBe('Normal text')
    })

    it('Parses bold', () => {
      expect(markdownToPango('**Bold Text**')).toBe('<b>Bold Text</b>')
    })

    it('Parses Header 3', () => {
      expect(markdownToPango('### Header 3')).toBe('<span weight="bold">Header 3</span>')
    })

    it('Parses Header 4', () => {
      expect(markdownToPango('#### Header 4')).toBe('<span weight="bold">Header 4</span>')
    })

    it('Parses Header 5', () => {
      expect(markdownToPango('##### Header 5')).toBe('<span weight="bold">Header 5</span>')
    })

    it('Parses Header 2', () => {
      expect(markdownToPango('## Header 2')).toBe('<span weight="bold" size="large">Header 2</span>')
    })

    it('Parses Header 1', () => {
      expect(markdownToPango('# Header 1')).toBe('<span weight="bold" size="x-large">Header 1</span>')
    })

    it('Parses inline code', () => {
      expect(markdownToPango('`Code`')).toBe('<span font_family="monospace">Code</span>')
    })

    it('Parses code block', () => {
      expect(markdownToPango('```\nBlock\n```')).toBe('<span font_family="monospace" size="small">\nBlock\n</span>')
    })

    it('Escapes XML characters properly', () => {
      expect(markdownToPango('Text with < and >')).toBe('Text with &lt; and &gt;')
    })

    it('Parses blockquotes', () => {
      expect(markdownToPango('> This is a quote')).toBe('<span alpha="70%"><i>▎ This is a quote</i></span>')
    })

    it('Parses strikethrough', () => {
      expect(markdownToPango('~~strikethrough~~')).toBe('<s>strikethrough</s>')
    })

    it('Parses italics', () => {
      expect(markdownToPango('*italic text*')).toBe('<i>italic text</i>')
    })

    it('Parses complex nested formatting', () => {
      const input = '**Bold** and *italic* with `code` and ~~strike~~'
      const expected = '<b>Bold</b> and <i>italic</i> with <span font_family="monospace">code</span> and <s>strike</s>'
      expect(markdownToPango(input)).toBe(expected)
    })

    it('Handles multiple blockquotes', () => {
      const input = '> Quote 1\n> Quote 2'
      const expected = '<span alpha="70%"><i>▎ Quote 1</i></span>\n<span alpha="70%"><i>▎ Quote 2</i></span>'
      expect(markdownToPango(input)).toBe(expected)
    })

    it('Parses bold and italic together (triple asterisks)', () => {
      expect(markdownToPango('***Bold and Italic***')).toBe('<b><i>Bold and Italic</i></b>')
    })

    it('Parses links', () => {
      expect(markdownToPango('[text](https://example.com)')).toBe('<a href="https://example.com">text</a>')
    })

    it('Adjacent italic spans both match', () => {
      expect(markdownToPango('*foo* *bar*')).toBe('<i>foo</i> <i>bar</i>')
    })

    it('No italic when asterisk is adjacent to a word character', () => {
      expect(markdownToPango('word*text*')).toBe('word*text*')
    })

    it('Italic does not cross newlines', () => {
      expect(markdownToPango('*foo\nbar*')).toBe('*foo\nbar*')
    })

    it('Protects asterisks inside inline code from italic processing', () => {
      const input = '*italic* and `*not italic*`'
      const expected = '<i>italic</i> and <span font_family="monospace">*not italic*</span>'
      expect(markdownToPango(input)).toBe(expected)
    })

    it('Protects asterisks inside code blocks from italic processing', () => {
      const input = '```\n*not italic*\n```'
      const expected = '<span font_family="monospace" size="small">\n*not italic*\n</span>'
      expect(markdownToPango(input)).toBe(expected)
    })

    it('Handles empty string', () => {
      expect(markdownToPango('')).toBe('')
    })

    it('Ignores unclosed bold tags', () => {
      expect(markdownToPango('**Unclosed bold text')).toBe('**Unclosed bold text')
    })

    it('Handles escaped markdown syntax (literal asterisks)', () => {
      expect(markdownToPango('\\*\\*literal asterisks\\*\\*')).toBe('**literal asterisks**')
    })

    it('Handles nested bold and italic', () => {
      expect(markdownToPango('**bold *italic* bold**')).toBe('<b>bold <i>italic</i> bold</b>')
    })

    it('Renders horizontal rules as a dim line', () => {
      const rule = '<span alpha="35%">──────────</span>'
      expect(markdownToPango('---\n***\n___\n- - -\n* * *\n_ _ _')).toBe(Array(6).fill(rule).join('\n'))
    })

    it('Renders bullet lists with indentation', () => {
      expect(markdownToPango('- one\n* **two**\n  + three')).toBe('• one\n• <b>two</b>\n  • three')
    })

    it('Keeps ordered list numbers', () => {
      expect(markdownToPango('1. **Bold** item\n2) Two')).toBe('1. <b>Bold</b> item\n2) Two')
    })

    it('Nests bold and italic closed by one run', () => {
      expect(markdownToPango('**watch *logs***')).toBe('<b>watch <i>logs</i></b>')
    })

    it('Leaves crossing emphasis literal instead of mis-nesting', () => {
      expect(markdownToPango('~~a *b~~ c*')).toBe('<s>a *b</s> c*')
    })

    it('Does not apply emphasis inside link URLs', () => {
      expect(markdownToPango('[the docs](https://example.com/a_b*c*d)')).toBe('<a href="https://example.com/a_b*c*d">the docs</a>')
    })

    it('Leaves spaced and intraword asterisks literal', () => {
      expect(markdownToPango('5 * 3 = 15 and 2*4')).toBe('5 * 3 = 15 and 2*4')
    })

    it('Keeps quote formatting balanced with inline emphasis', () => {
      expect(markdownToPango('> **Note:** quoted *text*')).toBe('<span alpha="70%"><i>▎ <b>Note:</b> quoted <i>text</i></i></span>')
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
            expect([sample.slice(0, n), balanced(line.markup)]).toEqual([sample.slice(0, n), true])
          }
        }
      }
    })

    it('Preserves newlines', () => {
      expect(markdownToPango('Line 1\nLine 2')).toBe('Line 1\nLine 2')
    })
  })

  describe('parseCodeBlock', () => {
    it('parses a simple code block', () => {
      const input = '```typescript\nconst a = 1;\n```'
      const result = parseCodeBlock(input)
      expect(result.language).toBe('typescript')
      expect(result.code).toBe('const a = 1;')
    })

    it('handles code blocks without language', () => {
      const input = '```\nplain text\n```'
      const result = parseCodeBlock(input)
      expect(result.language).toBe('')
      expect(result.code).toBe('plain text')
    })

    it('handles unclosed code blocks', () => {
      const input = '```js\nconsole.log("hi");'
      const result = parseCodeBlock(input)
      expect(result.language).toBe('js')
      expect(result.code).toBe('console.log("hi");')
    })
  })

  describe('parseTable', () => {
    it('parses a basic markdown table', () => {
      const input = '| Header 1 | Header 2 |\n| --- | --- |\n| Row 1 Col 1 | Row 1 Col 2 |\n| Row 2 Col 1 | Row 2 Col 2 |'
      const result = parseTable(input)
      expect(result.headers).toEqual(['Header 1', 'Header 2'])
      expect(result.rows).toEqual([
        ['Row 1 Col 1', 'Row 1 Col 2'],
        ['Row 2 Col 1', 'Row 2 Col 2']
      ])
    })

    it('normalizes row lengths to match headers', () => {
      const input = '| H1 | H2 |\n| --- | --- |\n| R1 |\n| R2 | C2 | C3 |'
      const result = parseTable(input)
      expect(result.headers).toEqual(['H1', 'H2'])
      expect(result.rows).toEqual([
        ['R1', ''],
        ['R2', 'C2']
      ])
    })
  })

  describe('parseMarkdownChunks', () => {
    it('splits text and code blocks', () => {
      const input = 'Intro text\n```js\ncode\n```\nOutro text'
      const chunks = parseMarkdownChunks(input)
      expect(chunks).toHaveLength(3)
      expect(chunks[0]).toEqual({ type: 'text', content: 'Intro text' })
      expect(chunks[1]).toEqual({ type: 'code', content: '```js\ncode\n```' })
      expect(chunks[2]).toEqual({ type: 'text', content: 'Outro text' })
    })

    it('identifies tables', () => {
      const input = 'Text before\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\nText after'
      const chunks = parseMarkdownChunks(input)
      expect(chunks).toHaveLength(3)
      expect(chunks[1].type).toBe('table')
      expect(chunks[1].content).toContain('| A | B |')
    })

    it('handles nested code blocks correctly', () => {
      const input = '````markdown\n```js\nconst x = 1;\n```\n````'
      const chunks = parseMarkdownChunks(input)
      expect(chunks).toHaveLength(1)
      expect(chunks[0].type).toBe('code')
      expect(chunks[0].content).toBe(input)
    })
  })

  describe('markdownToHtml', () => {
    it('renders inline formatting with HTML tags', () => {
      expect(markdownToHtml('**Bold** and *italic* and ~~gone~~')).toBe('<p><strong>Bold</strong> and <em>italic</em> and <s>gone</s></p>')
    })

    it('renders bold italic combined', () => {
      expect(markdownToHtml('***both***')).toBe('<p><strong><em>both</em></strong></p>')
    })

    it('renders headings as strong', () => {
      expect(markdownToHtml('## Title')).toBe('<p><strong>Title</strong></p>')
    })

    it('renders blockquotes as em', () => {
      expect(markdownToHtml('> quoted')).toBe('<p><em>quoted</em></p>')
    })

    it('renders links', () => {
      expect(markdownToHtml('[text](https://example.com)')).toBe('<p><a href="https://example.com">text</a></p>')
    })

    it('renders inline code and protects it from formatting', () => {
      expect(markdownToHtml('use `**not bold**` here')).toBe('<p>use <code>**not bold**</code> here</p>')
    })

    it('converts line breaks to <br/>', () => {
      expect(markdownToHtml('line one\nline two')).toBe('<p>line one<br/>line two</p>')
    })

    it('renders fenced code blocks as pre/code with language class', () => {
      expect(markdownToHtml('```js\nconst x = 1;\n```')).toBe('<pre><code class="language-js">const x = 1;</code></pre>')
    })

    it('renders tables', () => {
      const html = markdownToHtml('| A | B |\n|---|---|\n| 1 | 2 |')
      expect(html).toBe('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>')
    })

    it('escapes HTML in text', () => {
      expect(markdownToHtml('a < b & c')).toBe('<p>a &lt; b &amp; c</p>')
    })
  })
})
