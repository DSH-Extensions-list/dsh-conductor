/** Profile model assignments and native parent selection. @module */
import { assertModelAllowed } from './model-exclusions.js'
import type { Context } from '@deepseek-ai/cordis'
import { installModelSelection, type Agent, type ModelSelection } from '@deepseek-ai/dsh-agent'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-api-session-controller'

/** Persisted model and effort fields for the three orchestration roles. */
export interface RoleModelValues {
  /** Registered LLM provider for the parent; empty preserves the chat selection. */
  orchestratorProvider?: string
  /** Parent model id on that provider. */
  orchestratorModel?: string
  /** Parent reasoning effort; empty uses the selected model's default. */
  orchestratorReasoningEffort?: string
  /** Registered LLM provider for workers; distinct from the spawn transport. */
  subagentLlmProvider?: string
  /** Worker model id; legacy model-only settings inherit the parent's provider. */
  subagentModel?: string
  /** Worker reasoning effort; empty uses the selected model's default. */
  subagentReasoningEffort?: string
  /** Registered LLM provider for the final reviewer. */
  reviewerProvider?: string
  /** Reviewer model id; empty inherits the worker assignment. */
  reviewerModel?: string
  /** Reviewer reasoning effort; empty uses the selected model's default. */
  reviewerReasoningEffort?: string
}

/** Model fields that can be edited without unloading active workers. */
export const ROLE_MODEL_FIELDS = ['orchestratorProvider', 'orchestratorModel', 'orchestratorReasoningEffort',
  'subagentLlmProvider', 'subagentModel', 'subagentReasoningEffort', 'reviewerProvider', 'reviewerModel', 'reviewerReasoningEffort'] as const

/** An explicit assignment, or a legacy worker model that inherits its provider. */
export interface ModelAssignment {
  provider?: string
  model: string
  reasoningEffort?: ModelSelection['reasoningEffort']
}

/** Validated configured assignments; absence preserves the corresponding inherited selection. */
export interface RoleModels {
  orchestrator?: ModelSelection
  worker?: ModelAssignment
  reviewer?: ModelSelection
}

/** Resolve plain profile fields and reject incomplete assignments before execution.
 * @param values - current profile values.
 * @returns validated role assignments.
 */
export function resolveRoleModels(values: RoleModelValues): RoleModels {
  const read = (provider: string, model: string, effort: string, legacy = false): ModelAssignment | undefined => {
    if (!model) {
      if (provider || effort) throw new TypeError('Choose a model before assigning its provider or reasoning effort')
      return undefined
    }
    assertModelAllowed(model)
    if (!provider && !legacy) throw new TypeError('A model assignment needs its registered LLM provider')
    if ([provider, model, effort].some(value => value !== value.trim())) throw new TypeError('Model assignments cannot contain leading or trailing whitespace')
    return { ...(provider ? { provider } : {}), model, ...(effort ? { reasoningEffort: ReasoningEffortId(effort) } : {}) }
  }
  const parent = read(values.orchestratorProvider ?? '', values.orchestratorModel ?? '', values.orchestratorReasoningEffort ?? '')
  const worker = read(values.subagentLlmProvider ?? '', values.subagentModel ?? '', values.subagentReasoningEffort ?? '', true)
  const reviewer = read(values.reviewerProvider ?? '', values.reviewerModel ?? '', values.reviewerReasoningEffort ?? '')
  return {
    ...(parent === undefined ? {} : { orchestrator: { ...parent, provider: parent.provider! } }),
    ...(worker === undefined ? {} : { worker }),
    ...(reviewer === undefined ? {} : { reviewer: { ...reviewer, provider: reviewer.provider! } }),
  }
}

/** Resolve worker inheritance once for a run and keep its reviewer assignment independent.
 * @param configured - configured role assignments.
 * @param inherited - the parent's effective provider/model and explicitly owned effort.
 * @returns complete worker and reviewer selections.
 */
export function resolveChildModels(configured: RoleModels, inherited: ModelSelection): { worker: ModelSelection; reviewer: ModelSelection } {
  const worker = configured.worker === undefined ? { ...inherited } : {
    provider: configured.worker.provider ?? inherited.provider,
    model: configured.worker.model,
    ...(configured.worker.reasoningEffort === undefined ? {} : { reasoningEffort: configured.worker.reasoningEffort }),
  }
  return { worker, reviewer: configured.reviewer === undefined ? { ...worker } : { ...configured.reviewer } }
}

/** Seed saved parent choices before the loop captures its step selection.
 * New configured assignments apply on the next claimed message; unchanged settings
 * preserve a later manual chat choice. The Agent owns persistence and switch notices.
 */
export function installParentModelPolicy(ctx: Context, read: () => RoleModels, enabledFor: (agent: Agent) => boolean = () => true): void {
  const states = new WeakMap<Agent, { key?: string; dispose?: () => void }>()
  const select = (agent: Agent): void => {
    if (agent.session.header.origin === 'subagent' || !enabledFor(agent)) return
    const selected = read().orchestrator
    const key = JSON.stringify(selected)
    let state = states.get(agent)
    if (state === undefined) {
      state = { ...(ctx.get('sessionController') === undefined ? { dispose: ctx.effect(() => installModelSelection(agent.ctx)) } : {}) }
      states.set(agent, state)
    }
    if (state.key !== key) {
      if (selected !== undefined) agent.model.select(selected)
      state.key = key
    }
  }
  ctx.on('agent/created', ({ agent, source }) => { if (source === 'startup') select(agent); return undefined })
  // Inbox.claim publishes synchronously, before AgentModel.current is captured.
  ctx.on('agent/inbox/claimed', ({ agent }) => select(agent))
  ctx.on('agent/disposed', ({ agent }) => { states.get(agent)?.dispose?.(); states.delete(agent) })
}
