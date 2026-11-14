## 0.5.2

- Target DeepSeek Harness 0.2.2-rc.3 and matching Cordis 4.1.0 / Schemastery 3.19.0 dependencies.
- Pass subagent activation fields directly through the RC3 API so background and research workers start correctly.
- Update real runtime fixtures to exercise the RC3 activation contract.

## 0.5.1

- Remove the obsolete standalone `dsh-tool-subagent-control/list-agents` preset row. Alpha3 registers `list_agents` through the root control plugin and does not export that subpath.
- Exercise the shipped delegation rows through the real alpha preset registry and import every enabled shipped preset module, catching composition errors before installation.

## 0.5.0

- Target DSH 0.2.2-alpha.3 with exact published development/runtime peer versions and matching Cordis/Schemastery alpha dependencies.
- Move saved parent defaults and DeepSeek Flash max reasoning to Agent-owned model selection before step preparation. Preserve later manual chat choices while saved defaults are unchanged, child model routing, research bridge, and headless switch notices.
- Adapt test fixtures to the published tool-testkit and batched tool execution API; verify native routing, research, cancellation, queue ownership, settings, and permissions with the alpha runtime.
- Keep native subagent model labels and disable the composer model strip.

## 0.4.3

- Keep Research parent chat on the native selected route; Conductor saved lead settings apply only to Conductor mode.
- Expose an optional shared Research stage permit so Normal native Research workers share Conductor provider admission without selecting Conductor execution.

# Changelog

## 0.4.2

- Research critics now receive an explicit never-ask approval policy while retaining their read-only tool allowlist. Other mode policies are unchanged.

## 0.3.1

- Enforce operator exclusions for Astra and Qwen 27B across discovery, saved role settings, task routing and direct inference requests; keep DeepSeek Flash as the BharatCode recommendation.
- Show exact current-chat model, reasoning and pending selection changes above the message box, with uncollapsed full Conductor task routes.
- Explain Sol integration as combining changes, resolving conflicts and verifying the complete result.

## 0.3.0 — 2026-11-01

- Enforce a one-root Muse execution tree and disable internal workflows, session messaging and observers per run.
- Route every native delegation operation through Conductor, including short coordinator requests.
- Admit up to three managed children by default, with one shared BharatCode permit across DeepSeek/Qwen and no slot consumption by queued BharatCode work.
- Skip additional BharatCode tasks within a plan so other models can progress.
- Expose researched task-fit advice in the model catalog and coordinator guidance.

## 0.2.0 — 2026-11-01

- Discover native models and official Muse CLI models through `conductor_models`.
- Select and checkpoint an explicit provider/model/reasoning choice per task.
- Execute Muse tasks through the official account-authenticated CLI with structured results, bounded output, timeout, process-group cleanup, and owned cancellation.
- Share managed-child queue admission across model transports and preserve BharatCode serialization.
- Reject changed explicit task routes on resume and report external steering limitations clearly.

## 0.1.2

Replace synthetic context stops with model-aware policy: DeepSeek keeps its native 1M window without task/shared-budget failures; GPT uses verified OpenAI model limits and lower route capacity. Remove the old 1M enum from saved-plan tools so larger GPT windows can resume. Route changes defer to native enforcement instead of inheriting another model’s cap.

## 0.1.1

Show provider/model/reasoning in native Fleet names and task progress. Persist assigned models before dispatch and observed request models after execution begins. Preserve completed model history and compatibility with older checkpoints.

## 0.1.0

Initial Conductor fork: owned background runs, responsive coordinator conversation, globally serialized BharatCode child lifetimes, status/message/cancel tools, durable checkpoints, one-million-token context support, declared output allowance, full-access defaults, native model/reasoning selectors, and structured-output continuation compatibility.

Original Task Orchestrator history is archived under docs/upstream and preserved in git history.

## 0.4.1 — Research stage bridge

- Add versioned Research stage dispatch sharing child admission, native model budgets, observation and disposal with Conductor.
- Seed native Research lead defaults without applying generic Conductor planning prompts.
- Reject owner conflicts between Research and ordinary Conductor work; drain on unload.
