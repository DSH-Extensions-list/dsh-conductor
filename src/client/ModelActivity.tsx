/** Always-visible model evidence in the conversation input dock. @module */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type { TodoItem } from '@deepseek-ai/dsh-tool-todo/client'
interface Route { provider: string; model: string; reasoningEffort?: string }
interface Selection { lastUsed?: Route | null; next?: Route | null }
const label = (route: Route): string => `${route.provider}/${route.model}${route.reasoningEffort ? ` · ${route.reasoningEffort}` : ''}`
export function ModelActivity({ selection, todos }: { selection?: Selection; todos: readonly TodoItem[] }) {
  const route = selection?.lastUsed ?? selection?.next
  const tasks = todos.filter(todo => /^\[[^\]]+\].* · [^ /]+\/[^ ]+/.test(todo.content))
  if (!route && tasks.length === 0) return null
  const changed = selection?.lastUsed && selection.next && label(selection.lastUsed) !== label(selection.next)
  return <section aria-label="Models in this chat" style={{ border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 10, padding: '8px 12px', fontSize: 12, lineHeight: '18px', overflowWrap: 'anywhere', color: 'var(--dsw-alias-label-primary)' }}>
    {route ? <div>{selection?.lastUsed ? 'Last request: ' : 'Selected: '}<strong>{label(route)}</strong></div> : null}
    {changed ? <div>Next request: {label(selection!.next!)}</div> : null}
    {tasks.length ? <div style={{ marginTop: 4 }}><strong>Task models</strong><ul style={{ margin: '4px 0 0', paddingLeft: 18, maxHeight: 180, overflowY: 'auto' }}>{tasks.map(todo => <li key={todo.content}>{todo.content}</li>)}</ul><div style={{ color: 'var(--dsw-alias-label-secondary)' }}>“assigned” means no model request observed yet.</div></div> : null}
  </section>
}
export function ModelActivityDock({ useProjection }: PropsRuntime<'conversation.input.dock'>) {
  const selection = useProjection('modelSelection')
  const todos = useProjection('todos')
  return <ModelActivity selection={selection} todos={todos ?? []} />
}
