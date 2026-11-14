import {expect,it} from 'vitest'
import {inChatMode} from '../src/chat-mode.js'
it('uses the live retained preset rather than stale saved selection',()=>{
 const agent={ctx:{get:()=>({composedPreset:()=> 'standard'})},session:{snapshotEvents:()=>[{type:'agent-preset/selected',data:{agentPreset:'conductor'}}]}}
 expect(inChatMode(agent as never,'conductor')).toBe(false)
 expect(inChatMode(undefined,'conductor')).toBe(false)
 expect(inChatMode(undefined,'')).toBe(true)
})
