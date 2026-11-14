import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parse } from 'yaml'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Group from '@deepseek-ai/cordis-plugin-group'
import AgentPresets from '@deepseek-ai/dsh-agent-preset-registry'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import Subagents from '@deepseek-ai/dsh-subagent'
import * as Spawn from '@deepseek-ai/dsh-subagent-spawn-in-process'
import { SessionId } from '@deepseek-ai/dsh-session'
import { pathToFileURL } from 'node:url'

function preset() {
 const patch=parse(readFileSync(new URL('../cordis.patch.yml',import.meta.url),'utf8'),{customTags:[{tag:'tag:yaml.org,2002:js',resolve:(value:string)=>({__jsExpr:value})}]})
 return patch[0].insert.find((row:any)=>row.id==='preset-conductor').config
}
it('mounts the shipped delegation composition through the real preset registry without starting a model or child',async()=>{
 const ctx=new Context();ctx.baseUrl=pathToFileURL(process.cwd()+'/package.json').href
 try {
  await ctx.plugin(Loader);ctx.loader.builtins.group=Group
  await mountAgentLoopTestDependencies(ctx,{tools:{mode:'native'},workingDirectory:true})
  await ctx.plugin(Subagents);await ctx.plugin(Spawn,{providerName:'spawn'})
  await ctx.plugin(AgentPresets,{default:'conductor'})
  const config=preset(),delegation=config.plugins.find((row:any)=>row.id==='delegation')
  // Exercise the exact shipped child rows using real alpha plugins, not tool fixtures.
  // Workflow's program runtime is tested separately; it is a root-host service.
  await ctx.agentPresets.register({...config,plugins:[{...delegation,config:delegation.config.filter((row:any)=>!['workflow-ptc','tool-workflow'].includes(row.id))}]})
  await mountAgentLoopTestHarness(ctx)
  const handle=await ctx.agents.create({sessionId:SessionId('preset-delegation-smoke'),options:{provider:'fixture',model:'unused'},setup:async agentCtx=>{await ctx.agentPresets.mount(agentCtx,'conductor')}})
  expect(ctx.tools.definitions(handle.agent).map(tool=>tool.name)).toContain('list_agents')
  expect(handle.agent.status).toBe('idle')
  expect(ctx.agents.list()).toHaveLength(1)
 }finally{await ctx.fiber.dispose()}
})
it('imports every enabled module of the shipped preset against the published alpha packages',async()=>{
 const visit=async(rows:any[])=>{for(const row of rows){
  if(row.disabled===true||row.disabled?.__jsExpr&&Function('process',`return (${row.disabled.__jsExpr})`)(process))continue
  if(row.group){await visit(row.config);continue}
  const module=await import(row.name)
  expect(typeof (module.apply??module.default),row.name).toBe('function')
 }}
 await visit(preset().plugins)
})
