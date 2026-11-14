/** Research stage transport sharing Conductor's child admission and cleanup. */
import type { Agent } from "@deepseek-ai/dsh-agent";
import type { ObjectJsonSchema } from "@deepseek-ai/dsh-tools";
import type { TaskModel } from "./types.js";

export interface ResearchStageRequest {
  agent: Agent;
  stage: string;
  phase?: string;
  readOnly?: boolean;
  timeoutMs?: number;
  projectId?: string;
  runId?: string;
  cwd?: string;
  prompt: string;
  packetSchema: ObjectJsonSchema;
  model?: TaskModel;
  signal: AbortSignal;
}
export interface ResearchStageResult {
  packet: Record<string, unknown>;
  childId: string;
  model: { assigned: TaskModel; observed?: TaskModel };
  usage?: ResearchUsage;
}
interface Child {
  id: string;
  result: Promise<{
    stopReason: string;
    structured?: unknown;
    diagnostic?: string;
    usage?: ResearchUsage;
  }>;
  dispose(): Promise<void>;
}
export interface ResearchRunLease {
  projectId: string;
  runId: string;
}
export interface ResearchReservation extends ResearchRunLease {
  agent: Agent;
}
export interface ResearchBridgeDependencies {
  readLease?(ownerId: string): ResearchRunLease | undefined;
  writeLease?(
    ownerId: string,
    lease: ResearchRunLease,
    status: "held" | "released",
  ): Promise<void> | void;
  allowed(agent: Agent): boolean;
  busy(agent: Agent): boolean;
  resolve(request: ResearchStageRequest): Promise<TaskModel>;
  acquire(model: TaskModel, signal: AbortSignal): Promise<() => void>;
  start(
    request: ResearchStageRequest,
    model: TaskModel,
    signal: AbortSignal,
    onModel: (model: TaskModel) => void,
  ): Promise<Child>;
  close(): void;
}
export interface ResearchBridge {
  readonly version: 1;
  runStage(request: ResearchStageRequest): Promise<ResearchStageResult>;
  acquireStagePermit?(model: TaskModel, signal: AbortSignal): Promise<() => void>;
  active(ownerId: string): boolean;
  cancelOwner(ownerId: string): void;
  reserveRun(request: ResearchReservation): Promise<void>;
  releaseRun(ownerId: string, runId: string, projectId?: string): Promise<void>;
  dispose(): Promise<void>;
}
declare module "@deepseek-ai/cordis" {
  interface Context {
    conductorResearch: ResearchBridge;
  }
}

/** No model-specific fallback: a failed route is a visible stage error. */
export function createResearchBridge(
  deps: ResearchBridgeDependencies,
): ResearchBridge {
  const owners = new Map<
    string,
    { controller: AbortController; settled: Promise<unknown> }
  >();
  const leases = new Map<
    string,
    ResearchRunLease & { persisted?: Promise<void> }
  >();
  const leaseFor = (id: string) => {
    let lease = leases.get(id);
    if (!lease) {
      const saved = deps.readLease?.(id);
      if (saved) {
        if (!saved.projectId?.trim() || !saved.runId?.trim())
          throw Error("Invalid durable Research owner lease");
        leases.set(id, (lease = { ...saved }));
      }
    }
    return lease;
  };
  let disposed = false;
  const bridge: ResearchBridge = {
    version: 1,
    acquireStagePermit: (model, signal) => disposed ? Promise.reject(new Error("Research bridge is disposed")) : deps.acquire(model, signal),
    active: (id) => !disposed && (owners.has(id) || leaseFor(id) !== undefined),
    cancelOwner: (id) => {
      owners.get(id)?.controller.abort(new Error("Research owner disposed"));
    },
    async reserveRun({ agent, projectId, runId }) {
      if (disposed) throw Error("Research bridge is disposed");
      if (
        !agent?.id ||
        agent.session.header.origin === "subagent" ||
        (agent.session.id && agent.session.id !== agent.id)
      )
        throw Error("Research reservation requires its native parent owner");
      if (
        typeof projectId !== "string" ||
        !projectId.trim() ||
        typeof runId !== "string" ||
        !runId.trim()
      )
        throw Error("Research reservation requires project/run identity");
      const old = leaseFor(agent.id);
      if (old && (old.projectId !== projectId || old.runId !== runId))
        throw Error("This owner is bound to another Research project/run");
      if (deps.busy(agent))
        throw Error("This owner already has active ordinary work");
      if (old) {
        // A native record may have been appended before a failed flush. Reading
        // it restores the immediate hold, never proof of durable admission.
        old.persisted ??= Promise.resolve()
          .then(() => deps.writeLease?.(agent.id, { projectId, runId }, "held"))
          .then(() => {});
        await old.persisted;
        return;
      }
      const lease = {
        projectId,
        runId,
        persisted: undefined as Promise<void> | undefined,
      };
      leases.set(agent.id, lease);
      // Claim synchronously; failed durability keeps admission withheld.
      lease.persisted = Promise.resolve()
        .then(() => deps.writeLease?.(agent.id, { projectId, runId }, "held"))
        .then(() => {});
      await lease.persisted;
    },
    async releaseRun(id, runId, projectId) {
      const lease = leaseFor(id);
      if (
        !lease ||
        lease.runId !== runId ||
        (projectId !== undefined && lease.projectId !== projectId)
      )
        return;
      if (owners.has(id))
        throw Error(
          "Research child cleanup must finish before releasing its owner",
        );
      await lease.persisted?.catch(() => {});
      await deps.writeLease?.(
        id,
        { projectId: lease.projectId, runId: lease.runId },
        "released",
      );
      if (leases.get(id) === lease) leases.delete(id);
    },
    runStage(request) {
      if (disposed)
        return Promise.reject(new Error("Research bridge is disposed"));
      const lease = leaseFor(request.agent.id);
      const continuation =
        !!lease &&
        lease.projectId === request.projectId &&
        lease.runId === request.runId;
      if (lease && !continuation)
        return Promise.reject(
          new Error("This owner is bound to another Research project/run"),
        );
      if (
        request.agent.session.header.origin === "subagent" ||
        (!continuation && !deps.allowed(request.agent))
      )
        return Promise.reject(
          new Error("Choose the native Research mode for research execution"),
        );
      if (owners.has(request.agent.id) || deps.busy(request.agent))
        return Promise.reject(
          new Error(
            "This owner already has active work; inspect it before starting another stage",
          ),
        );
      if (
        !request.prompt?.trim() ||
        !request.packetSchema ||
        request.packetSchema.type !== "object"
      )
        return Promise.reject(
          new Error("A stage prompt and object packet schema are required"),
        );
      const timeoutMs = request.timeoutMs ?? 1_800_000;
      if (
        !Number.isInteger(timeoutMs) ||
        timeoutMs < 1 ||
        timeoutMs > 7_200_000
      )
        return Promise.reject(
          new Error("Research stage timeout must be 1..7200000 milliseconds"),
        );
      const reservation =
        request.projectId && request.runId
          ? bridge.reserveRun({
              agent: request.agent,
              projectId: request.projectId,
              runId: request.runId,
            })
          : Promise.resolve();
      const controller = new AbortController();
      const signal = AbortSignal.any([
        request.signal,
        controller.signal,
        AbortSignal.timeout(timeoutMs),
      ]);
      const work = async (): Promise<ResearchStageResult> => {
        await reservation;
        signal.throwIfAborted();
        const assigned = await abortable(
          deps.resolve({ ...request, signal }),
          signal,
        );
        signal.throwIfAborted();
        const release = await deps.acquire(assigned, signal);
        let child: Child | undefined;
        let observed: TaskModel | undefined;
        let abort: (() => void) | undefined;
        let cleanup: Promise<void> | undefined;
        let cleanupFailed = false;
        const dispose = (): Promise<void> =>
          (cleanup ??= (async () => {
            try {
              await child?.dispose();
              release();
            } catch (error) {
              cleanupFailed = true;
              deps.close();
              throw error;
            }
          })());
        try {
          child = await deps.start(request, assigned, signal, (model) => {
            observed = { ...model };
          });
          abort = () => {
            void dispose().catch(() => {});
          };
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) abort();
          const result = await child.result;
          signal.throwIfAborted();
          if (
            result.stopReason !== "completed" &&
            !(
              result.stopReason === "max-tokens" &&
              result.structured !== undefined
            )
          )
            throw new Error(
              `Research child stopped: ${result.stopReason}${result.diagnostic ? ` — ${result.diagnostic}` : ""}`,
            );
          if (
            !result.structured ||
            typeof result.structured !== "object" ||
            Array.isArray(result.structured)
          )
            throw new Error(
              "Research child did not commit a structured stage packet",
            );
          return {
            packet: result.structured as Record<string, unknown>,
            childId: child.id,
            ...(result.usage ? { usage: result.usage } : {}),
            model: { assigned, ...(observed ? { observed } : {}) },
          };
        } finally {
          if (abort) signal.removeEventListener("abort", abort);
          await dispose();
          if (cleanupFailed) deps.close();
        }
      };
      // Claim synchronously so same-owner concurrent admissions cannot race route discovery.
      const settled = Promise.resolve()
        .then(work)
        .finally(() => {
          owners.delete(request.agent.id);
        });
      owners.set(request.agent.id, { controller, settled });
      return settled;
    },
    async dispose() {
      disposed = true;
      for (const owner of owners.values())
        owner.controller.abort(new Error("Conductor Research bridge unloaded"));
      await Promise.allSettled(
        [...owners.values()].map((owner) => owner.settled),
      );
      leases.clear();
    },
  };
  return bridge;
}

/** Catalog discovery can be read-only but non-cancellable; do not hold owner teardown on it. */
async function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  let rejectAbort!: (error: unknown) => void;
  const stopped = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  const abort = (): void =>
    rejectAbort(signal.reason ?? new Error("Research discovery aborted"));
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  try {
    return await Promise.race([work, stopped]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

export interface ResearchUsage {
  calls: number;
  reportedCalls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number | null;
  complete: boolean;
  source: "native-session-usage";
}
/** Use provider-reported counts; missing usage never becomes a claimed zero. */
export function summarizeResearchUsage(
  events: Iterable<{ type: string; data: unknown }>,
): ResearchUsage {
  const result: ResearchUsage = {
    calls: 0,
    reportedCalls: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    totalTokens: 0,
    complete: true,
    source: "native-session-usage",
  };
  for (const event of events) {
    if (
      event.type !== "assistant/message" &&
      event.type !== "assistant/attempt"
    )
      continue;
    result.calls++;
    const usage = (event.data as { usage?: Record<string, unknown> }).usage;
    if (
      !usage ||
      !Number.isFinite(usage.inputTokens) ||
      !Number.isFinite(usage.outputTokens)
    ) {
      result.complete = false;
      result.totalTokens = null;
      continue;
    }
    result.reportedCalls++;
    for (const key of [
      "inputTokens",
      "outputTokens",
      "cacheReadTokens",
      "cacheWriteTokens",
    ] as const) {
      const value = usage[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0)
        result[key] += value;
    }
    if (result.totalTokens !== null) {
      if (
        typeof usage.totalTokens === "number" &&
        Number.isFinite(usage.totalTokens)
      )
        result.totalTokens += usage.totalTokens;
      else result.totalTokens = null;
    }
  }
  return result;
}
