import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildContext, estimateMessageTokens, estimateTokens, slimTurn, truncateMiddle } from '@/lib/agent/context.js'
import { OLD_TOOL_RESULT_MAX_CHARS, TOOL_RESULT_MAX_CHARS } from '@/lib/constants.js'
import type { ChatMessage, Tool } from '@/lib/providers/index.js'

const text = (tokens: number): string => {
  return 'x'.repeat(tokens * 4)
}

const user = (content: string): ChatMessage => {
  return { role: 'user', content }
}

const assistant = (content: string): ChatMessage => {
  return { role: 'assistant', content }
}

const tool = (content: string): ChatMessage => {
  return { role: 'tool', tool_name: 'fetch_web_page', content }
}

describe('estimateTokens', () => {
  it('uses four characters per token', () => {
    assert.equal(estimateTokens('abcdefgh'), 2)
    assert.equal(estimateTokens('abc'), 1)
  })

  it('counts thinking, files and images', () => {
    const message: ChatMessage = {
      role: 'user',
      content: text(10),
      thinking: text(5),
      files: [{ name: '', content: text(20) }],
      images: ['a']
    }
    assert.equal(estimateMessageTokens(message), 35 + 768)
  })
})

describe('truncateMiddle', () => {
  it('leaves short text untouched', () => {
    assert.equal(truncateMiddle('hello', 10), 'hello')
  })

  it('keeps head and tail with a marker', () => {
    const result = truncateMiddle('a'.repeat(70) + 'b'.repeat(30) + 'c'.repeat(100), 100)
    assert.equal(result.startsWith('a'.repeat(70)), true)
    assert.equal(result.endsWith('c'.repeat(30)), true)
    assert.ok(result.includes('[...truncated 100 chars...]'))
  })
})

describe('buildContext', () => {
  it('returns everything when it fits', () => {
    const messages = [user('hi'), assistant('hello'), user('how are you')]
    const result = buildContext({ system: 'sys', messages, tools: [], numCtx: 4096 })
    assert.deepEqual(result.messages, messages)
    assert.equal(result.droppedMessages, 0)
    assert.equal(result.truncatedResults, 0)
  })

  it('drops the oldest whole turns first', () => {
    const messages = [user(text(400)), assistant(text(400)), user(text(400)), assistant(text(400)), user('latest')]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 2000 })
    assert.equal(result.droppedMessages, 2)
    assert.equal(result.messages[0], messages[2])
    assert.equal(result.messages.at(-1), messages[4])
  })

  it('always keeps the current turn even when over budget', () => {
    const messages = [user(text(100)), assistant(text(100)), user(text(5000))]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 1000 })
    assert.deepEqual(result.messages, [messages[2]])
    assert.equal(result.droppedMessages, 2)
  })

  it('counts system prompt and tool schemas against the budget', () => {
    const messages = [user(text(300)), assistant(text(300)), user('now')]
    const tools: Tool[] = [{ type: 'function', function: { name: 'big', description: text(1500), parameters: {} } }]
    const withoutTools = buildContext({ system: '', messages, tools: [], numCtx: 2048 })
    const withTools = buildContext({ system: '', messages, tools, numCtx: 2048 })
    assert.equal(withoutTools.droppedMessages, 0)
    assert.equal(withTools.droppedMessages, 2)
  })

  it('truncates old tool results harder than current ones', () => {
    const big = 'y'.repeat(TOOL_RESULT_MAX_CHARS * 2)
    const messages = [user('q1'), tool(big), assistant('a1'), user('q2'), tool(big)]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 100000 })
    assert.equal(result.truncatedResults, 2)
    assert.ok(result.messages[1].content.length < OLD_TOOL_RESULT_MAX_CHARS + 100)
    assert.ok(result.messages[4].content.length < TOOL_RESULT_MAX_CHARS + 100)
    assert.ok(result.messages[4].content.length > OLD_TOOL_RESULT_MAX_CHARS + 100)
    assert.equal(messages[1].content, big)
  })

  it('never starts with an orphaned tool message', () => {
    const messages = [user(text(500)), { ...assistant(''), tool_calls: [] }, tool(text(500)), assistant(text(500)), user('next')]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 1000 })
    assert.equal(result.messages[0].role, 'user')
  })
})

const research = (urls: string[]): ChatMessage => {
  return {
    role: 'assistant',
    content: '',
    tool_calls: urls.map((url, index) => {
      return { id: '', function: { index, name: 'fetch_web_page', arguments: { url } } }
    })
  }
}

describe('slimTurn', () => {
  it('keeps the question and the report with a numbered source list', () => {
    const turn = [
      user('deep neural networks'),
      research(['https://en.wikipedia.org/wiki/Deep_learning', 'https://example.org/']),
      tool(text(1000)),
      tool(text(1000)),
      { ...assistant('Deep learning stacks layers [1].'), thinking: 'hmm' }
    ]
    assert.deepEqual(slimTurn(turn), [
      turn[0],
      {
        role: 'assistant',
        content:
          'Deep learning stacks layers [1].\n\nSources:\n[1] Deep learning · en.wikipedia.org — https://en.wikipedia.org/wiki/Deep_learning\n[2] example.org — https://example.org/'
      }
    ])
  })

  it('keeps text messages without adding sources when no tool ran', () => {
    const turn = [user('hi'), assistant('hello')]
    assert.deepEqual(slimTurn(turn), turn)
  })
})

describe('buildContext with large earlier turns', () => {
  const deepSearchTurn = (): ChatMessage[] => {
    return [
      user('deep neural networks'),
      research(['https://en.wikipedia.org/wiki/Deep_learning']),
      tool(text(OLD_TOOL_RESULT_MAX_CHARS)),
      tool(text(OLD_TOOL_RESULT_MAX_CHARS)),
      assistant('Deep learning stacks layers [1].')
    ]
  }

  it('keeps a slim version of a turn that does not fit', () => {
    const messages = [...deepSearchTurn(), user('tell me more')]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 1000 })
    assert.equal(result.droppedMessages, 0)
    assert.equal(result.slimmedTurns, 1)
    assert.deepEqual(
      result.messages.map((m) => {
        return m.role
      }),
      ['user', 'assistant', 'user']
    )
    assert.ok(result.messages[1].content.includes('Sources:\n[1] Deep learning'))
    assert.equal(result.messages[1].tool_calls, undefined)
  })

  it('drops a turn whose slim version does not fit either', () => {
    const turn = deepSearchTurn()
    turn[4] = assistant(text(2000))
    const messages = [...turn, user('tell me more')]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 1000 })
    assert.equal(result.slimmedTurns, 0)
    assert.equal(result.droppedMessages, 5)
    assert.deepEqual(result.messages, [messages[5]])
  })

  it('keeps a turn in full when it fits', () => {
    const messages = [...deepSearchTurn(), user('tell me more')]
    const result = buildContext({ system: '', messages, tools: [], numCtx: 100000 })
    assert.equal(result.slimmedTurns, 0)
    assert.equal(result.droppedMessages, 0)
    assert.deepEqual(
      result.messages.map((m) => {
        return m.role
      }),
      messages.map((m) => {
        return m.role
      })
    )
  })
})
