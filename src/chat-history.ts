import { randomUUID } from 'node:crypto'
import type { UIMessage } from 'ai'
import type { LocalDatabase } from './database.ts'
import { HttpError } from './http-error.ts'

export function chatThreadId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) throw new HttpError(422, '会话编号无效')
  return value
}

type Turn = { question_json: string; answer_json: string | null }

// Persist the visible answer and chart snapshots, never the system context,
// reasoning, medical-record tool output or individual named workouts.
function savedAnswer(message: UIMessage): UIMessage {
  const parts: UIMessage['parts'] = []
  for (const part of message.parts) {
    if (part.type === 'text') parts.push({ type: 'text', text: part.text })
    if (part.type === 'tool-daily_health_insights' && part.state === 'output-available') {
      const { context } = part.output as { context: { days_with_data: number } }
      parts.push({ type: part.type, toolCallId: part.toolCallId, state: 'output-available', input: part.input, output: { context: { days_with_data: context.days_with_data } } })
    }
    if (part.type !== 'tool-garmin_daily_metrics' && part.type !== 'tool-garmin_activities' && part.type !== 'tool-health_metric_trend') continue
    if (part.state !== 'output-available') continue
    const output = part.type === 'tool-garmin_activities' ? { summary: (part.output as { summary: unknown }).summary } : part.output
    parts.push({ type: part.type, toolCallId: part.toolCallId, state: 'output-available', input: part.input, output })
  }
  return { id: message.id, role: 'assistant', parts }
}

export class ChatHistory {
  constructor(private db: LocalDatabase) {}

  list(profile: string) {
    return this.db.rows(`SELECT t.thread_id AS id,t.title,s.updated_at,s.turns FROM ai_chat_turns t JOIN (
      SELECT MIN(rowid) AS first_row, MAX(created_at) AS updated_at, COUNT(*) AS turns, MAX(rowid) AS latest
      FROM ai_chat_turns WHERE profile_id=:profile GROUP BY thread_id
    ) s ON t.rowid=s.first_row ORDER BY s.latest DESC`, { profile })
  }

  messages(profile: string, thread: string, recent = false): UIMessage[] {
    const rows = this.db.rows<Turn>(`SELECT question_json,answer_json FROM ai_chat_turns
      WHERE profile_id=:profile AND thread_id=:thread ORDER BY rowid DESC LIMIT :limit`, { profile, thread, limit: recent ? 6 : -1 })
    return rows.reverse().flatMap(row => row.answer_json
      ? [JSON.parse(row.question_json), JSON.parse(row.answer_json)] : [JSON.parse(row.question_json)])
  }

  async start(profile: string, thread: string, question: UIMessage): Promise<string> {
    const id = randomUUID()
    const text = question.parts.filter(part => part.type === 'text').find(part => !part.text.startsWith('<attachment name='))?.text ?? ''
    const title = text.trim().replace(/\s+/g, ' ').slice(0, 48) || '健康问答'
    this.db.run(`INSERT INTO ai_chat_turns(id,profile_id,thread_id,title,question_json,created_at)
      VALUES(:id,:profile,:thread,:title,:question,:now)`, { id, profile, thread, title, question, now: new Date().toISOString() })
    await this.db.persist()
    return id
  }

  async finish(id: string, message: UIMessage) {
    const answer = savedAnswer(message)
    if (!answer.parts.length) return
    // An in-flight reply cannot recreate a deleted conversation.
    this.db.run('UPDATE ai_chat_turns SET answer_json=:answer WHERE id=:id', { id, answer })
    await this.db.persist()
  }

  async remove(profile: string, thread: string) {
    this.db.run('DELETE FROM ai_chat_turns WHERE profile_id=:profile AND thread_id=:thread', { profile, thread })
    await this.db.persist()
  }
}
