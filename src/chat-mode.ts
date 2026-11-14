/** Scope orchestration to the native chat preset; headless users may retain legacy mode. */
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
export function inChatMode(agent: Agent | undefined, mode: string): boolean {
  if (!mode) return true
  if (!agent) return false
  const registry = agent.ctx?.get('agentPresets') as { composedPreset(ctx: Context): string | undefined } | undefined
  if (registry) return registry.composedPreset(agent.ctx) === mode
  // Headless/native test compositions can persist selection without a registry.
  const selected = [...agent.session.snapshotEvents()].reverse().find(event => (event.type as string) === 'agent-preset/selected')
  return (selected?.data as { agentPreset?: string } | undefined)?.agentPreset === mode
}
