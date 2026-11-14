/** Task-fit guidance from current official docs and attributed practitioner reports. @module */
const advice: Record<string, string[]> = {
  'codex/gpt-6.1-sol': ['coordination, planning and integration', 'general implementation and final review'],
  'codex/gpt-6-luna': ['bounded fixes and targeted tests', 'extraction and routine independent checks'],
  'codex/gpt-6.1-terra': ['visual frontend and browser QA', 'documentation and natural writing'],
  'bharatcode/deepseek-v4.1-flash': ['bulk implementation and refactoring', 'input-heavy code investigation'],
  'muse/muse-spark-1.3': ['feature implementation and build/test loops', 'isolated frontend or browser work'],
}
export function assignmentAdvice(provider: string, model: string): string[] { return [...advice[`${provider}/${model}`] ?? []] }

export const MODEL_ASSIGNMENT_GUIDANCE = 'Choose models by the task and current conductor_models catalog, not by an invented universal ranking. '
  + 'Keep Sol as the coordinator/planner/integrator. Use Luna for bounded fixes and targeted tests; Terra for visual frontend/browser QA and writing; '
  + 'Muse Spark 1.3 for isolated feature implementation and build/test loops; DeepSeek Flash for bulk implementation/refactors and large code investigations; '
  + 'Never use Astra or Qwen 27B. Use DeepSeek Flash for BharatCode tasks. Sol integration means combining worker changes, resolving conflicts and checking the complete result. '
  + 'DeepSeek Flash uses the single BharatCode slot. Other independent models may run alongside that single BharatCode child within the configured concurrent-child limit. Omit dispatch maxWorkers unless you mean to reduce the TOTAL task-graph count including final review; it is not the concurrent-child limit. '
  + 'Declare exact file ownership, use disjoint scopes or separate workspaces for independent work, and sequence dependent or conflicting edits. '
  + 'These are starting recommendations from official positioning and mixed practitioner reports, not measured guarantees in this installation. '
  + 'Use acceptance checks and concrete failure evidence to revise future assignments. Never change an explicit saved task model during resume or silently substitute another model.'

/** Require deliberate new choices while leaving the legacy checkpoint parser compatible. */
export function validateNewModelChoices(tasks: import('./types.js').PlannedTask[], discovered: boolean, museAvailable: boolean, museDecision?: string): void {
  if (!discovered) throw new Error('Call unfiltered conductor_models before creating a new plan')
  for (const task of tasks) {
    if (!task.model) throw new Error(`${task.id}: choose an explicit model from conductor_models`)
    if (!task.modelReason?.trim()) throw new Error(`${task.id}: supply modelReason explaining task fit`)
  }
  if (museAvailable && !museDecision?.trim()) throw new Error('Supply museDecision explaining Muse selection or omission for this work')
}
