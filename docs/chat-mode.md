# Conductor chat mode (0.4.0)

The native chat-mode picker contains **Conductor**, alongside Standard, PTC and the other installed presets. This installation chooses Conductor for new chats. Select another preset before the first message to opt out; DSH locks a started chat's composition. Existing chats keep their current preset.

Conductor owns orchestration prompts, parent role defaults, guarded delegation, worker queues and the Flash/max preference only in its own mode. All managed native workers still share one admission queue and the single BharatCode permit across chats. Standard and other modes can use their ordinary delegation and manual model choices. Saved run status/message/cancel and exact resume remain available in their owning chat, including pre-upgrade Standard chats; starting a new plan requires Conductor mode.

New plans call the unfiltered `conductor_models` catalog first, then give every task (including review) an explicit model and a short `modelReason`. When the catalog reports the official Muse CLI available, `museDecision` explains why Muse was selected or omitted. This makes choices deliberate without forcing a Muse worker on unsuitable tasks. The catalog checks executable/version/login presence, not entitlement; a selected Muse worker must still succeed through the official account-authenticated CLI. Model failure is reported, never silently replaced. Legacy saved plans retain their routes and can resume without the new planning fields.

The Conductor preset copies the current deployment's public Standard composition at packaging time, retaining tools, skills and native plan mode. Later upstream Standard changes do not automatically change this packaged copy; refresh it when upgrading the host. No native DSH source or Codex installation is patched.

For headless installations, `chatMode: ''` preserves legacy global operation. The bundle sets `chatMode: conductor` and `requireExplicitModels: true`. The mode setting `off` controls automatic planning inside Conductor; it does not change the native chat preset. New explicit dispatch is still allowed in Conductor when automation is off.
