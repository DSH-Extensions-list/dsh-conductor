import { describe, expect, it } from 'vitest'
import { discoverModels, resolveTaskRoute } from '../src/model-catalog.js'
import { resolveRoleModels } from '../src/model-policy.js'
import { taskModelFor } from '../src/runner.js'
import type { LlmRuntime } from '@deepseek-ai/dsh-llm'

describe('operator model exclusions', () => {
  const ids = ['gpt-6-astra', 'qwen-3.8-27b', 'gpt-6-luna', 'deepseek-v4.1-flash']
  const llm = { listProviders: () => [{ id: 'native' }], listModels: async () => ids.map(id => ({ id })), resolveModelInfo: async (_p: string, id: string) => ({ id, name: id }) } as unknown as LlmRuntime
  it('omits Astra and Qwen from discovery while retaining Luna and Flash', async () => {
    const catalog = await discoverModels(llm, { available: false })
    expect(catalog.models.map(m => m.model)).toEqual(['gpt-6-luna', 'deepseek-v4.1-flash'])
  })
  for (const model of ids.slice(0, 2)) it(`rejects explicit, saved-role and inherited ${model} routes`, async () => {
    await expect(resolveTaskRoute(llm, { provider: 'native', model }, { available: false }, new AbortController().signal)).rejects.toThrow(/disabled by operator policy/)
    expect(() => resolveRoleModels({ subagentLlmProvider: 'native', subagentModel: model })).toThrow(/disabled by operator policy/)
    expect(() => taskModelFor({ role: 'implementer' } as never, { workerModel: { provider: 'native', model } })).toThrow(/disabled by operator policy/)
  })
})
