import { describe, it, expect } from "vitest";
import { createResearchBridge } from "../src/research-bridge.ts";
const agent = {
  id: "owner",
  session: { header: { origin: undefined } },
} as any;
const schema = {
  type: "object",
  properties: { verdict: { type: "string" } },
  required: ["verdict"],
  additionalProperties: false,
} as any;
function setup() {
  let disposed = 0,
    released = 0,
    closed = false;
  const bridge = createResearchBridge({
    allowed: () => true,
    busy: () => false,
    acquire: async () => () => released++,
    resolve: async () => ({
      provider: "bharatcode",
      model: "deepseek-v4.1-flash",
      reasoningEffort: "max",
    }),
    start: async () => ({
      id: "child",
      result: Promise.resolve({
        stopReason: "completed",
        structured: { verdict: "Good" },
      }),
      dispose: async () => {
        disposed++;
      },
    }),
    close: () => {
      closed = true;
    },
  });
  return { bridge, stats: () => ({ disposed, released, closed }) };
}
describe("Research bridge shared lifecycle", () => {
  it("returns actual structured packet and preserves assigned and observed distinction", async () => {
    const { bridge, stats } = setup();
    const result = await bridge.runStage({
      agent,
      stage: "subset",
      projectId: "p",
      prompt: "test",
      packetSchema: schema,
      signal: new AbortController().signal,
    });
    expect(result.packet).toEqual({ verdict: "Good" });
    expect(result.model.assigned.reasoningEffort).toBe("max");
    expect(result.model.observed).toBeUndefined();
    expect(stats()).toEqual({ disposed: 1, released: 1, closed: false });
  });
  it("does not admit research work into a busy ordinary Conductor owner", async () => {
    const b = createResearchBridge({
      allowed: () => true,
      busy: () => true,
    } as any);
    await expect(
      b.runStage({
        agent,
        stage: "subset",
        prompt: "t",
        packetSchema: schema,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/active/);
    await b.dispose();
  });
  it("retains admission through cleanup and closes lane on failed cleanup", async () => {
    let released = 0,
      closed = 0;
    const b = createResearchBridge({
      allowed: () => true,
      busy: () => false,
      acquire: async () => () => released++,
      resolve: async () => ({
        provider: "bharatcode",
        model: "deepseek-v4.1-flash",
      }),
      start: async () => ({
        id: "c",
        result: Promise.resolve({
          stopReason: "completed",
          structured: { verdict: "Good" },
        }),
        dispose: async () => {
          throw Error("cleanup");
        },
      }),
      close: () => closed++,
    });
    await expect(
      b.runStage({
        agent,
        stage: "s",
        prompt: "p",
        packetSchema: schema,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/cleanup/);
    expect(released).toBe(0);
    expect(closed).toBe(1);
    await b.dispose();
  });
  it("rejects use from other modes and unstructured stopped workers", async () => {
    const { bridge } = setup();
    await bridge.dispose();
    await expect(
      bridge.runStage({
        agent,
        stage: "s",
        prompt: "p",
        packetSchema: schema,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/disposed/);
  });
});

it("unload aborts discovery even if model catalog does not support cancellation", async () => {
  let began!: () => void;
  const started = new Promise<void>((r) => (began = r));
  let observed: AbortSignal | undefined;
  const bridge = createResearchBridge({
    allowed: () => true,
    busy: () => false,
    resolve: async (request) => {
      observed = request.signal;
      began();
      return new Promise(() => {});
    },
    acquire: async () => () => {},
    start: async () => {
      throw Error("must not start");
    },
    close: () => {},
  });
  const work = bridge.runStage({
    agent,
    stage: "s",
    prompt: "p",
    packetSchema: schema,
    signal: new AbortController().signal,
  });
  await started;
  const stopped = expect(work).rejects.toThrow(/unload|abort/i);
  await bridge.dispose();
  await stopped;
  expect(observed?.aborted).toBe(true);
  expect(bridge.active(agent.id)).toBe(false);
});

it("stage time limit aborts active work and awaits child cleanup", async () => {
  let cleanup = 0;
  let childSignal: AbortSignal | undefined;
  const bridge = createResearchBridge({
    allowed: () => true,
    busy: () => false,
    resolve: async () => ({ provider: "test", model: "test" }),
    acquire: async () => () => {},
    start: async (_r, _m, signal) => {
      childSignal = signal;
      return {
        id: "c",
        result: new Promise((resolve) =>
          signal.addEventListener(
            "abort",
            () => resolve({ stopReason: "aborted" }),
            { once: true },
          ),
        ),
        dispose: async () => {
          cleanup++;
        },
      };
    },
    close: () => {},
  });
  await expect(
    bridge.runStage({
      agent,
      stage: "s",
      prompt: "p",
      packetSchema: schema,
      timeoutMs: 15,
      signal: new AbortController().signal,
    }),
  ).rejects.toThrow(/timeout|aborted/i);
  expect(childSignal?.aborted).toBe(true);
  expect(cleanup).toBe(1);
  await bridge.dispose();
});

it("usage totals preserve native disjoint cache counts and disclose missing reports", async () => {
  const { summarizeResearchUsage } = await import("../src/research-bridge.ts");
  const value = summarizeResearchUsage([
    {
      type: "assistant/message",
      data: {
        usage: {
          inputTokens: 10,
          outputTokens: 5,
          cacheReadTokens: 20,
          totalTokens: 35,
        },
      },
    },
    { type: "assistant/attempt", data: {} },
  ]);
  expect(value).toMatchObject({
    calls: 2,
    reportedCalls: 1,
    inputTokens: 10,
    cacheReadTokens: 20,
    outputTokens: 5,
    complete: false,
    totalTokens: null,
  });
});

it("reserves the scientific run between stages and permits only its captured project/run after mode navigation", async () => {
  let selected = true;
  const b = createResearchBridge({
    allowed: () => selected,
    busy: () => false,
    acquire: async () => () => {},
    resolve: async () => ({ provider: "test", model: "test" }),
    start: async () => ({
      id: "c",
      result: Promise.resolve({
        stopReason: "completed",
        structured: { ok: true },
      }),
      dispose: async () => {},
    }),
    close: () => {},
  });
  const request = {
    agent,
    projectId: "p",
    runId: "r",
    stage: "s",
    prompt: "p",
    packetSchema: schema,
    signal: new AbortController().signal,
  };
  await b.runStage(request);
  expect(b.active(agent.id)).toBe(true);
  selected = false;
  await b.runStage(request);
  await expect(b.runStage({ ...request, projectId: "other" })).rejects.toThrow(
    /Research|owner|bound/i,
  );
  await b.releaseRun(agent.id, "r");
  expect(b.active(agent.id)).toBe(false);
  await b.dispose();
});

it("restores a durable owner lease after bridge/agent teardown and releases only the matching clean run", async () => {
  const saved = new Map<string, any>();
  let allowed = true;
  const deps = {
    allowed: () => allowed,
    busy: () => false,
    resolve: async () => ({ provider: "test", model: "test" }),
    acquire: async () => () => {},
    start: async () => ({
      id: "c",
      result: Promise.resolve({
        stopReason: "completed",
        structured: { ok: true },
      }),
      dispose: async () => {},
    }),
    close: () => {},
    readLease: (id: string) => saved.get(id),
    writeLease: async (id: string, lease: any, status: string) => {
      if (status === "held") saved.set(id, { ...lease });
      else saved.delete(id);
    },
  };
  let bridge = createResearchBridge(deps);
  await bridge.reserveRun({ agent, projectId: "p", runId: "r" });
  bridge.cancelOwner(agent.id);
  expect(bridge.active(agent.id)).toBe(true);
  await bridge.dispose();
  bridge = createResearchBridge(deps);
  expect(bridge.active(agent.id)).toBe(true);
  allowed = false;
  await bridge.reserveRun({ agent, projectId: "p", runId: "r" });
  await expect(
    bridge.reserveRun({ agent, projectId: "other", runId: "other" }),
  ).rejects.toThrow(/bound|owner|lease/i);
  await bridge.releaseRun(agent.id, "wrong", "p");
  expect(bridge.active(agent.id)).toBe(true);
  await bridge.releaseRun(agent.id, "r", "p");
  expect(bridge.active(agent.id)).toBe(false);
  expect(saved.size).toBe(0);
  await bridge.dispose();
});

it("restored reservations reject subagent identities and ordinary work already admitted before restoration", async () => {
  const { bridge } = setup();
  await expect(
    bridge.reserveRun({
      agent: { ...agent, session: { header: { origin: "subagent" } } } as any,
      projectId: "p",
      runId: "r",
    }),
  ).rejects.toThrow(/owner|subagent|parent/i);
  await bridge.dispose();
  const busy = createResearchBridge({
    allowed: () => true,
    busy: () => true,
  } as any);
  await expect(
    busy.reserveRun({ agent, projectId: "p", runId: "r" }),
  ).rejects.toThrow(/active|busy/i);
  expect(busy.active(agent.id)).toBe(false);
  await busy.dispose();
});

it("revalidates restored held records after an append succeeded but its durability flush rejected", async () => {
  const saved = new Map<string, any>();
  let durable = false,
    writes = 0,
    starts = 0;
  const deps = {
    allowed: () => true,
    busy: () => false,
    readLease: (id: string) => saved.get(id),
    writeLease: async (id: string, lease: any, status: string) => {
      writes++;
      if (status === "held") saved.set(id, { ...lease });
      else saved.delete(id);
      if (!durable) throw Error("native flush unavailable");
    },
    resolve: async () => ({ provider: "test", model: "test" }),
    acquire: async () => () => {},
    start: async () => {
      starts++;
      return {
        id: "child",
        result: Promise.resolve({
          stopReason: "completed",
          structured: { ok: true },
        }),
        dispose: async () => {},
      };
    },
    close: () => {},
  };
  let bridge = createResearchBridge(deps);
  await expect(
    bridge.reserveRun({ agent, projectId: "p", runId: "r" }),
  ).rejects.toThrow(/flush/);
  expect(writes).toBe(1);
  await bridge.dispose();
  bridge = createResearchBridge(deps);
  expect(bridge.active(agent.id)).toBe(true);
  await expect(
    bridge.runStage({
      agent,
      projectId: "p",
      runId: "r",
      stage: "protocol",
      prompt: "fixture",
      packetSchema: schema,
      signal: new AbortController().signal,
    }),
  ).rejects.toThrow(/flush/);
  expect(writes).toBe(2);
  expect(starts).toBe(0);
  expect(bridge.active(agent.id)).toBe(true);
  await bridge.dispose();
  durable = true;
  bridge = createResearchBridge(deps);
  await bridge.runStage({
    agent,
    projectId: "p",
    runId: "r",
    stage: "protocol",
    prompt: "fixture",
    packetSchema: schema,
    signal: new AbortController().signal,
  });
  expect(writes).toBe(3);
  expect(starts).toBe(1);
  await bridge.releaseRun(agent.id, "r", "p");
  expect(bridge.active(agent.id)).toBe(false);
  await bridge.dispose();
});

it("exposes the shared stage permit to native Research and rejects admission after unload", async () => {
  const {bridge,stats}=setup();
  const release=await bridge.acquireStagePermit!({provider:"bharatcode",model:"deepseek-v4.1-flash"},new AbortController().signal);
  expect(stats().released).toBe(0);
  release();expect(stats().released).toBe(1);
  await bridge.dispose();
  await expect(bridge.acquireStagePermit!({provider:"bharatcode",model:"deepseek-v4.1-flash"},new AbortController().signal)).rejects.toThrow("disposed");
});
