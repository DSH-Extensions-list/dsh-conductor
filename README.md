# DSH Conductor

Keep talking to your coordinator while workers do the work. Conductor dispatches a saved task graph in the background, queues native and official Muse CLI children, and delivers reviewed results to the owning conversation.

An MIT fork of [DSH Task Orchestrator](https://github.com/hasan-aghayev/dsh-task-orchestrator), with a new background lifecycle, child lane, full-context budgets, controls and settings. See [attribution](THIRD_PARTY_NOTICES.md) and the [source comparison](docs/research/alternatives.md).

## Choosing models per task

I use `conductor_models` to give the coordinator a live catalog of the registered DSH models and the standard models supported by the official Muse CLI. It includes exact provider/model ids, reasoning choices, transport, and provider-local discovery errors. Discovery checks configuration and CLI login presence; an actual model request still has to establish account access.

Each task can set its own model:

```json
{"id":"inspect","owner":"inspector","title":"Inspect source","role":"researcher","prompt":"Inspect the source and return evidence.","dependsOn":[],"readOnly":true,"writeScopes":[],"model":{"provider":"codex","model":"gpt-6-luna","reasoningEffort":"low"}}
```

Use `provider: "muse"` with a model returned by `conductor_models` for an official Muse CLI worker. Native DSH models keep the in-process spawn path. Every explicit route and reasoning choice is checked before any task starts; an unavailable route fails visibly. Omitting `model` retains the saved worker/reviewer defaults. Explicit selections are part of the saved assignment and cannot silently change on resume.

### Official Muse CLI

Muse subscription tasks run through `muse exec` with account login. They never use the OpenAI-compatible subscription-key route. Install and sign in to the official CLI first. The plugin finds `muse` in the current user's local bin/PATH, or uses deployment setting `museExecutable` / environment variable `DSH_MUSE_EXECUTABLE`. The deployment's `museTimeoutMs` defaults to 30 minutes.

The CLI owns its context, compaction, and output policy; native DSH token-budget fields are not applied to it. A task result must be a schema-valid final report from the matching root CLI run with a successful exit. Read-only tasks disable filesystem writes and shell; authorized editing tasks keep the CLI sandbox and disable interactive approval prompts. The current process-tree supervision requires Linux.

The configured child queue is shared across native and external workers, including reviewers. Its default capacity is three, with a separate hard limit of one BharatCode child. The existing single-child BharatCode admission is also preserved. Conductor frees an external slot only after the CLI's owned process group is stopped and cleanup finishes. If process cleanup cannot be established, the lane closes and reports failure rather than admitting another process.

`conductor_status` retains the selected/observed model, task evidence, and failures. `conductor_cancel` requests termination of an owned CLI run; its slot stays occupied until process cleanup finishes. The CLI transport does not support live steering through `conductor_message`: cancel, wait for disposal, and resume the saved task with `resumeContext`. Conductor never invents delivery or falls back to another model.

Muse now receives a runtime execution capacity of one (including its root), with workflow launches, local session messaging and observers disabled. Native spawning is rejected even if the model asks for it. Conductor also guards its coordinator's direct native delegation tools. See [the model assignment guide](docs/model-routing.md) for the tested controls, task differentiation, sources, and shell/security boundaries.

## Defaults

The package preset selects **Codex / GPT-6.1 Sol / Medium** for the coordinator and final reviewer, and **BharatCode / DeepSeek v4.1 Flash** for workers. These routes must already exist in your DSH profile. BharatCode DeepSeek Flash always uses max reasoning. Saved parent defaults are recorded through `agent.model.select()` when a new parent starts and when a newly claimed message sees changed settings. Later manual chat selections remain effective until the saved defaults change; a change during step preparation applies to a later message. All three roles have model and reasoning selectors in **Settings → Conductor**. Choose other available routes there; unsupported selections fail visibly rather than silently substituting a model.

- Background dispatch returns an accepted run ID immediately. The coordinator can answer another prompt while the run remains pending.
- By default, up to three Conductor-managed children run across conversations and model transports, while BharatCode retains a hard single-child admission limit. The permit lasts through child disposal, not just one API response. Extra tasks queue. The lead remains outside the child queue; final reviewers retain their dependency gates and share child admission.
- DeepSeek workers use their **1,000,000-token provider window** with no additional Conductor task/shared-context rejection, plus the selected adapter's complete configured per-response output allowance. The current BharatCode declaration is **32,000 output tokens**, not an independently measured backend maximum. Conductor ignores obsolete model-authored context caps such as 98K/114K for DeepSeek and GPT. GPT uses exact documented OpenAI model ceilings and any smaller route-reported capacity, rather than a blanket 1M clamp. See [verified GPT limits](docs/openai-context-policy.md).
- Native full-access workers, including reviewers, receive all tools available in their preset plus `danger-full-access` / `approval: never`. Review-only assignments are instructions, not filesystem confinement. Nested delegation tools are guarded so they cannot bypass the provider-aware queue. Other plugins and external processes are outside that queue.
- Native Fleet/subagent names include the selected provider, model and reasoning level. Queued task rows mark that selection as assigned; once a model request starts, TODO/status records its actual route. Completed tasks retain their recorded model even after selector changes, and old checkpoints without model evidence stay unknown.
- Final review is required by default. Success requires every task's structured evidence and an approved review. Failures, cancellation and missing context are reported with partial evidence.

Context capacity includes input, output and overhead; a million-token window does not mean a million input tokens plus another full output allowance. Conductor does not pad prompts to fill the window or invent capacity above the selected provider's metadata. No aggregate token-spend cap is added; task/start/retry and context controls remain explicit settings.

## Install when existing work is idle

Conductor 0.5.1 targets **DSH 0.2.2-alpha.3**, Node.js >=22.19. Build a tarball or use a release asset. In a CLI-managed profile:

```sh
dsh plugin --profile web add ./dsh-conductor-0.3.0.tgz
```

For an Electron-managed desktop profile, use its plugin manager instead of modifying the profile package files directly. Installing/replacing plugins can unload code: wait until existing runs are finished. Disable the previous orchestration extension before enabling Conductor so two planning guards do not compete. Conductor's manifest is additive and does not disable any standard or third-party rows itself.

Package replacement can unload active workers. Install through the desktop plugin manager when the profile is idle; retain existing settings.

## Use

Ask for ordinary implementation, investigation or review work. Substantial human requests get plan-first guidance and an implementation guard. Complexity detection is heuristic; short answers use ordinary chat, and an explicit delegation request is always available. Terminal notices are evidence deliveries and cannot themselves trigger another planning loop.

| Tool | Behavior |
| --- | --- |
| `conductor_models` | Discover exact available task routes, reasoning choices, and transport diagnostics. |
| `conductor_dispatch` | Save the assigned plan, start/queue children and return a background run ID. `runId` plus corrected context resumes a saved run. |
| `conductor_status` | Show this conversation's current/latest or specified run, task states, child IDs and evidence. |
| `conductor_message` | Deliver new instructions or information to an active assigned task. |
| `conductor_cancel` | Cancel an owned run, dispose active children and release queued admissions. |

You can continue the conversation, ask for status, or redirect an active worker. One run per coordinator is active at a time. A separate project/conversation can have a separate run while sharing the configured child queue and the BharatCode-specific lane. Follow-up work can steer the current run or be dispatched after it settles.

Settings changes are staged and saved atomically with revision checks. Running runs keep their captured model/policy choices; a new run uses saved changes. Controls include background mode, full access, other-model context fallback, worker output, task slots, review, starts/retries and context estimates. DeepSeek/GPT automatic context policies supersede the fallback and synthetic shared caps. Model-window overflow uses DSH’s canonical recovery code so existing compaction can handle it; DeepSeek’s true provider overflow remains provider/native-harness owned. Output `0` means the selected adapter's declared output allowance. Optional `respectTaskBudgets: true` allows explicit per-task reductions for advanced deployments.

## Output-limit continuation

Keep the existing `max-tokens-continue` extension enabled. It continues the **same in-process worker** with its retained conversation when output is truncated. Conductor accepts a sticky `max-tokens` outcome only when a final structured result actually committed and validates; truncated tool arguments, missing capture, aborts and errors remain unsuccessful. The continuation extension retains its own retry/progress settings (the inspected version defaults to nine continuations); Conductor does not pretend those are unlimited.

Retained conversation is subject to the host's existing compaction, image-offload and tool-output policies. The continuation hook cannot reconstruct content that the host has already removed. External CLI/SDK workers would need their own continuation setup; Conductor supports in-process `spawn` and the official Muse CLI; the CLI owns its continuation behavior.

## Persistence and boundaries

Native TODO events save complete assignments, attempts, children, reports and review evidence. Status can reconstruct a saved checkpoint after a process interruption. Conductor does not silently restart interrupted write tasks; an explicit resume preserves completed evidence and refuses to duplicate a live child. Per-session controls cannot address another coordinator's runs. Plugin shutdown cancels and awaits owned executions, including foreground compatibility mode.

Workers share the workspace. Writes are serialized by default; declared scopes help scheduling and prompts, while full-access tools remain able to reach other files. Task evidence and model review are useful checks, not proof that arbitrary generated code is correct.

## Development

```sh
corepack pnpm@12.4.1 install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm pack
```

Tests use the real DSH loop/spawn services with a deterministic adapter, temporary files and barriers. They prove dispatch, conversation responsiveness, queue ownership, cancellation, permissions, selectors and continuation mechanics without paid/live model calls. See [verification](VERIFICATION.md) for the current run and its limits.

### Exact model visibility and exclusions

Task model labels remain in the native subagent list and TODO/status evidence. The composer model strip is disabled. “Assigned” is distinguished from observed request evidence. Astra and Qwen 27B are excluded from Conductor discovery and rejected in saved defaults, dispatch and direct requests while this plugin is enabled. I use DeepSeek Flash for BharatCode work; the one-child BharatCode limit remains in force.

## Research Studio bridge (0.4.1)

The optional `conductorResearch` v1 service admits typed research-stage packets through the same child lane as ordinary Conductor tasks. Native Research sessions use the saved lead-model policy while retaining their own research controller; generic Conductor plan-first prompts do not run in Research mode. The bridge rejects another active run for the same owner, checks exact native model availability, records assigned/observed routes, preserves DeepSeek Flash maximum reasoning, blocks nested delegation and holds its lane through child cleanup. A critic phase may receive a read-only tool set. Official Muse remains supported for ordinary Conductor graphs; arbitrary Research stage-packet execution currently requires a native DSH route.

The companion Research Studio extension owns stage transitions, experiment jobs and scientific evidence. Bridge transport tests do not establish scientific performance.

Held Research project/run identities are recorded in the owning native session. Restoring a project or reloading Conductor with unresolved compute keeps that same owner's generic dispatch blocked; restored scientific execution awaits a successful persistence barrier. An explicit clean terminal snapshot releases the matching hold. This protection is scoped to the native owner and does not claim a global GPU lock or exclusion of unrelated owners. Native Research is excluded from generic planning guards even when a legacy unscoped Conductor configuration is loaded. Stage calls default to a finite30-minute deadline, and actual native usage records retain completeness/call coverage rather than inventing dollar totals.
