/** Operator exclusions apply across providers, saved defaults and direct requests. @module */
export function modelAllowed(model: string): boolean {
  return !/astra/i.test(model) && !/qwen.*27[._ -]?b/i.test(model)
}
export function assertModelAllowed(model: string): void {
  if (!modelAllowed(model)) throw new Error(`Model ${model} is disabled by operator policy. Use DeepSeek Flash for BharatCode work; use Sol, Luna, Terra or official Muse for other tasks.`)
}
