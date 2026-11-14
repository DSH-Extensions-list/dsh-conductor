import { expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LlmAdapter, ReasoningEffortId, createUserMessage, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { defineTool } from '@deepseek-ai/dsh-tools'
import Subagents from '@deepseek-ai/dsh-subagent'
import * as Todo from '@deepseek-ai/dsh-tool-todo'
import * as Conductor from '../src/index.ts'

it('selects Flash max before tool activation and prompt capture, including manual effort changes', async () => {
 const ctx = new Context(), requests: GenerateOptions[] = [], prepared: string[] = [], activated: string[] = []
 class Adapter extends LlmAdapter {
  override async resolveModel(provider: string, model: string) { return {provider,id:model,name:model,reasoning:{efforts:[{id:ReasoningEffortId('max'),name:'Max'},{id:ReasoningEffortId('high'),name:'High'}]}} }
  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> { requests.push(options); yield {type:'finish',reason:{kind:'stop'}} }
 }
 try {
  await mountAgentLoopTestDependencies(ctx,{tools:{mode:'native'},workingDirectory:true})
  await ctx.plugin(Subagents); await ctx.plugin(Todo,{allowParallelInProgress:true}); await ctx.plugin(Conductor,{mode:'off'})
  ctx.tools.register(defineTool({ name: 'max_probe', description: 'Capture activation route', parameters: {}, output: { schema: { type: 'object', additionalProperties: false, properties: {} } }, execute: async () => ({}) }), { when: ({modelSelection}) => { activated.push(String(modelSelection.reasoningEffort)); return true } })
  ctx.on('system-prompt/assemble',async (_assembly,context,next)=>{ prepared.push(String(context.modelSelection?.reasoningEffort)); return next() })
  const harness=await mountAgentLoopTestHarness(ctx); ctx.llm.registerAdapter(['bharatcode'],new Adapter())
  const parent=await harness.create(SessionId('alpha3-flash'),{provider:'bharatcode',model:'deepseek-v4.1-flash'})
  const send=async()=>{parent.followup(createUserMessage({content:[{type:'text',text:'hello'}],source:{kind:'user'}}));await parent.whenIdle()}
  await send()
  parent.model.select({provider:'bharatcode',model:'deepseek-v4.1-flash',reasoningEffort:ReasoningEffortId('high')})
  await send()
  expect(requests.map(request=>request.reasoningEffort)).toEqual(['max','max'])
  expect(prepared).toEqual(['max','max'])
  expect(activated).toEqual(['max','max'])
 } finally {await ctx.fiber.dispose()}
})
