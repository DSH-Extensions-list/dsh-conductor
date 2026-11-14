import {expect,it} from 'vitest'
import {validateNewModelChoices} from '../src/model-assignment.js'
const task={id:'work',model:{provider:'muse',model:'muse-spark-1.3'},modelReason:'Isolated feature and test loop'}
it('rejects undiscovered catalogs, implicit defaults and unexplained Muse omission before dispatch',()=>{
 expect(()=>validateNewModelChoices([task] as never,false,false,undefined)).toThrow('conductor_models')
 expect(()=>validateNewModelChoices([{id:'implicit'}] as never,true,false,undefined)).toThrow('explicit model')
 expect(()=>validateNewModelChoices([{...task,modelReason:''}] as never,true,false,undefined)).toThrow('modelReason')
 expect(()=>validateNewModelChoices([task] as never,true,true,undefined)).toThrow('museDecision')
 expect(()=>validateNewModelChoices([task] as never,true,true,'Muse owns the isolated feature loop')).not.toThrow()
})
