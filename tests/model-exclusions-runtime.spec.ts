import { expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LlmAdapter, createUserMessage, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import Subagents from '@deepseek-ai/dsh-subagent'
import * as Spawn from '@deepseek-ai/dsh-subagent-spawn-in-process'
import * as Todo from '@deepseek-ai/dsh-tool-todo'
import * as Conductor from '../src/index.js'
for (const model of ['gpt-6-astra', 'qwen-3.8-27b']) it(`blocks a directly selected ${model} before its provider adapter is invoked`, async () => {
  const ctx = new Context(); let calls = 0
  class Adapter extends LlmAdapter {
    override async resolveModel(provider: string, model: string) { return { provider, id: model, name: model } }
    override async *stream(): AsyncIterable<StreamChunk> { calls++; yield { type: 'finish', reason: { kind: 'stop' } } }
  }
  try {
    await mountAgentLoopTestDependencies(ctx, { tools: { mode: 'native' }, workingDirectory: true })
    await ctx.plugin(Subagents); await ctx.plugin(Spawn, { providerName: 'spawn' }); await ctx.plugin(Todo, { allowParallelInProgress: true })
    await ctx.plugin(Conductor, { mode: 'off' })
    const harness = await mountAgentLoopTestHarness(ctx)
    ctx.llm.registerAdapter(['fixture'], new Adapter())
    const parent = await harness.create(SessionId('excluded-'+model), { provider: 'fixture', model })
    parent.followup(createUserMessage({ content: [{ type: 'text', text: 'Say hello.' }], source: { kind: 'user' } }))
    await parent.whenIdle()
    expect(calls).toBe(0)
    expect(JSON.stringify(parent.session.snapshotEvents())).toContain('disabled by operator policy')
  } finally { await ctx.fiber.dispose() }
})
