import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Conversation } from '@/lib/db/types.js'
import type { ChatMessage } from '@/lib/providers/index.js'
import { buildExport, describeImport, parseImport, planImport, toTransferConversation, type TransferConversation } from '@/lib/transfer.js'

const T1 = '2026-11-01T10:00:00.000Z'
const T2 = '2026-11-02T10:00:00.000Z'
const T3 = '2026-11-03T10:00:00.000Z'

function conversation(id: number, partial: Partial<Conversation> = {}): Conversation {
  return { id, title: `chat ${id}`, model: 'llama', created_at: T1, updated_at: T1, ...partial }
}

function messages(...contents: string[]): ChatMessage[] {
  return contents.map((content, i) => {
    return { role: i % 2 === 0 ? 'user' : 'assistant', content }
  })
}

function entry(id: number, partial: Partial<TransferConversation> = {}): TransferConversation {
  return {
    id,
    title: `chat ${id}`,
    model: 'llama',
    created_at: T1,
    updated_at: T1,
    pinned: false,
    messages: messages('hi', 'hello'),
    ...partial
  }
}

function applyPlan(local: Conversation[], imported: TransferConversation[]): Conversation[] {
  const plan = planImport(local, imported)
  const result = local.map((c) => {
    return (
      plan.replaced.find((r) => {
        return r.conversation.id === c.id
      })?.conversation ?? c
    )
  })
  return [
    ...result,
    ...plan.added.map((a) => {
      return a.conversation
    })
  ]
}

describe('buildExport and parseImport', () => {
  it('round-trips conversations without their embeddings', () => {
    const local = conversation(1, { pinned: true, embeddings: [0.1, 0.2] })
    const file = buildExport([toTransferConversation(local, messages('hi', 'hello'))], T3)
    assert.equal(file.format, 'gnome-ai-chat-conversations')
    assert.ok(!JSON.stringify(file).includes('embeddings'))
    assert.deepEqual(parseImport(JSON.stringify(file)), [entry(1, { pinned: true })])
  })

  it('keeps the optional message fields', () => {
    const message: ChatMessage = {
      role: 'assistant',
      content: 'x',
      thinking: 'hm',
      images: ['abc'],
      files: [{ name: 'a.txt', content: 'a' }],
      tool_name: 't',
      command: 'deepsearch'
    }
    const file = buildExport([entry(1, { messages: [message] })], T3)
    assert.deepEqual(parseImport(JSON.stringify(file))[0].messages, [message])
  })

  it('reads the old single-conversation export', () => {
    const old = { conversation: { id: 7, title: 'old', model: 'm', created_at: T1 }, messages: [{ role: 'user', content: 'hi' }] }
    assert.deepEqual(parseImport(JSON.stringify(old)), [
      { id: 7, title: 'old', model: 'm', created_at: T1, updated_at: undefined, pinned: false, messages: [{ role: 'user', content: 'hi' }] }
    ])
  })

  it('drops invalid conversations and messages', () => {
    const file = {
      format: 'gnome-ai-chat-conversations',
      version: 1,
      conversations: [
        { id: 1, created_at: T1, messages: [{ role: 'user', content: 'ok' }, { role: 'robot', content: 'no' }, { role: 'user' }, 'text'] },
        { id: 'x', created_at: T1, messages: [] },
        { id: 2, messages: [] },
        { id: 3, created_at: T1 },
        null
      ]
    }
    const parsed = parseImport(JSON.stringify(file))
    assert.equal(parsed.length, 1)
    assert.equal(parsed[0].title, 'Imported chat')
    assert.deepEqual(parsed[0].messages, [{ role: 'user', content: 'ok' }])
  })

  it('rejects files that are not an export', () => {
    assert.throws(
      () => {
        return parseImport('not json')
      },
      { message: /not valid JSON/ }
    )
    assert.throws(
      () => {
        return parseImport('[1, 2]')
      },
      { message: /not a conversation export/ }
    )
    assert.throws(
      () => {
        return parseImport('{"name": "something else"}')
      },
      { message: /not a conversation export/ }
    )
    assert.throws(
      () => {
        return parseImport(JSON.stringify({ format: 'gnome-ai-chat-conversations', version: 2, conversations: [] }))
      },
      { message: /newer version/ }
    )
  })
})

describe('planImport', () => {
  it('adds conversations that are missing', () => {
    const plan = planImport([conversation(1)], [entry(2, { created_at: T2, pinned: true })])
    assert.equal(plan.unchanged, 0)
    assert.deepEqual(plan.replaced, [])
    assert.deepEqual(plan.added, [
      {
        conversation: { id: 2, title: 'chat 2', model: 'llama', created_at: T2, updated_at: T1, pinned: true },
        messages: messages('hi', 'hello')
      }
    ])
  })

  it('adds nothing when the same file is imported twice', () => {
    const file = [entry(1), entry(2, { created_at: T2, updated_at: T2 })]
    const first = applyPlan([], file)
    assert.equal(first.length, 2)
    const second = planImport(first, file)
    assert.deepEqual(second.added, [])
    assert.deepEqual(second.replaced, [])
    assert.equal(second.unchanged, 2)
  })

  it('lets the newest version win', () => {
    const local = [conversation(1, { updated_at: T2, title: 'local' })]
    const newer = planImport(local, [entry(1, { updated_at: T3, title: 'file', model: 'other', messages: messages('a', 'b', 'c') })])
    assert.deepEqual(newer.replaced, [
      {
        conversation: { id: 1, title: 'file', model: 'other', created_at: T1, updated_at: T3, pinned: false },
        messages: messages('a', 'b', 'c')
      }
    ])
    assert.deepEqual(newer.added, [])
    const older = planImport(local, [entry(1, { updated_at: T1, title: 'file' })])
    assert.deepEqual(older.replaced, [])
    assert.equal(older.unchanged, 1)
    assert.equal(planImport(local, [entry(1, { updated_at: T2 })]).unchanged, 1)
  })

  it('falls back to the creation date when a side has no update date', () => {
    const local = [conversation(1, { updated_at: undefined })]
    assert.equal(planImport(local, [entry(1, { updated_at: T2 })]).replaced.length, 1)
    assert.equal(planImport([conversation(1, { updated_at: T2 })], [entry(1, { updated_at: undefined })]).unchanged, 1)
  })

  it('keeps a conversation pinned when either side is pinned', () => {
    const pinnedLocal = planImport([conversation(1, { pinned: true })], [entry(1, { updated_at: T2 })])
    assert.equal(pinnedLocal.replaced[0].conversation.pinned, true)
    const pinnedFile = planImport([conversation(1)], [entry(1, { updated_at: T2, pinned: true })])
    assert.equal(pinnedFile.replaced[0].conversation.pinned, true)
  })

  it('gives a free id to a conversation whose id is taken, and finds it again later', () => {
    const local = [conversation(5, { created_at: T1 })]
    const file = [entry(5, { created_at: T2, updated_at: T2, title: 'other chat' })]
    const merged = applyPlan(local, file)
    assert.deepEqual(
      merged.map((c) => {
        return c.id
      }),
      [5, 6]
    )
    assert.equal(merged[0].title, 'chat 5')
    const again = planImport(merged, file)
    assert.deepEqual(again.added, [])
    assert.deepEqual(again.replaced, [])
    assert.equal(again.unchanged, 1)
  })

  it('keeps only the newest of two entries for the same conversation', () => {
    const plan = planImport([], [entry(1, { updated_at: T1, title: 'old' }), entry(1, { updated_at: T2, title: 'new' })])
    assert.equal(plan.added.length, 1)
    assert.equal(plan.added[0].conversation.title, 'new')
  })

  it('never replaces a locked conversation', () => {
    const plan = planImport([conversation(1)], [entry(1, { updated_at: T3 })], (id) => {
      return id === 1
    })
    assert.deepEqual(plan.replaced, [])
    assert.equal(plan.unchanged, 1)
  })
})

describe('describeImport', () => {
  it('summarizes the result', () => {
    assert.equal(describeImport({ added: [], replaced: [], unchanged: 0 }), 'Nothing to import')
    assert.equal(describeImport({ added: [], replaced: [], unchanged: 2 }), 'Nothing new to import, 2 chats already up to date')
    const item = { conversation: conversation(1), messages: [] }
    assert.equal(describeImport({ added: [item], replaced: [], unchanged: 0 }), 'Imported 1 chat')
    assert.equal(
      describeImport({ added: [item, item, item], replaced: [item], unchanged: 12 }),
      'Imported 3 chats, updated 1, 12 unchanged'
    )
  })
})
