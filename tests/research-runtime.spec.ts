import { describe, it, expect } from "vitest";
import { Context } from "@deepseek-ai/cordis";
import { SessionId } from "@deepseek-ai/dsh-session";
import {
  LlmAdapter,
  ToolCallId,
  type GenerateOptions,
  type StreamChunk,
} from "@deepseek-ai/dsh-llm";
import {
  mountAgentLoopTestDependencies,
  mountAgentLoopTestHarness,
} from "@deepseek-ai/dsh-agent-loop-testkit";
import Subagents from "@deepseek-ai/dsh-subagent";
import * as Spawn from "@deepseek-ai/dsh-subagent-spawn-in-process";
import * as Todo from "@deepseek-ai/dsh-tool-todo";
import * as Conductor from "../src/index.ts";

const output = {
  type: "object",
  properties: {
    verdict: { type: "string" },
    evidence: { type: "array", items: { type: "string" } },
  },
  required: ["verdict", "evidence"],
  additionalProperties: false,
} as any;

describe("Research bridge native production loop", () => {
  it.each([false, true])("executes a structured native stage without approval, readOnly=%s", async (readOnly) => {
    const ctx = new Context();
    const requests: GenerateOptions[] = [];
    class Adapter extends LlmAdapter {
      override async listModels() {
        return [
          { provider: "bharatcode", id: "deepseek-v4.1-flash", name: "Flash" },
        ];
      }

      override async resolveModel(provider: string, model: string) {
        return {
          provider,
          id: model,
          name: model,
          context: { contextWindow: 1_000_000 },
          defaultMaxTokens: 32_000,
          reasoning: {
            efforts: [{ id: "max", name: "Maximum" }],
            defaultEffort: "max",
          },
        };
      }
      override async modelInfo() {
        return {
          context: { contextWindow: 1_000_000 },
          defaultMaxTokens: 32_000,
          reasoning: {
            efforts: [{ id: "max", name: "Maximum" }],
            defaultEffort: "max",
          },
        };
      }
      override async *stream(
        options: GenerateOptions,
      ): AsyncIterable<StreamChunk> {
        requests.push(options);
        const id = ToolCallId("packet"),
          args = JSON.stringify({
            verdict: "Good",
            evidence: ["actual scripted adapter; no scientific result"],
          });
        yield { type: "block-start", index: 0, blockType: "tool-call" };
        yield {
          type: "tool-call-delta",
          index: 0,
          id,
          name: "structured_output",
          argumentsDelta: args,
        };
        yield {
          type: "block-end",
          index: 0,
          block: {
            type: "tool-call",
            id,
            name: "structured_output",
            arguments: args,
          },
        };
        yield { type: "finish", reason: { kind: "tool-calls" } };
      }
    }
    try {
      await mountAgentLoopTestDependencies(ctx, {
        tools: { mode: "native" },
        workingDirectory: true,
      });
      await ctx.plugin(Subagents);
      await ctx.plugin(Spawn, { providerName: "spawn" });
      await ctx.plugin(Todo, { allowParallelInProgress: true });
      await ctx.plugin(Conductor, {
        chatMode: "conductor",
        subagentLlmProvider: "bharatcode",
        subagentModel: "deepseek-v4.1-flash",
        subagentReasoningEffort: "max",
      });
      const approvalPolicies: unknown[] = [];
      ctx.on('agent/created', ({agent}) => {
        if (agent.session.header.origin === 'subagent') approvalPolicies.push(...agent.session.snapshotEvents().filter(e => e.type === 'approval/policy').map(e => e.data));
      });
      const harness = await mountAgentLoopTestHarness(ctx);
      ctx.llm.registerAdapter(["codex", "bharatcode"], new Adapter());
      const owner = await harness.create(SessionId("research-owner"), {
        provider: "codex",
        model: "lead",
      });
      owner.session.append(
        "agent-preset/selected" as any,
        { agentPreset: "research" } as any,
      );
      const result = await ctx.conductorResearch.runStage({
        agent: owner,
        projectId: "project",
        stage: "limitations",
        readOnly,
        phase: readOnly ? "critique" : "stage",
        prompt:
          "Return a scripted schema packet for transport qualification only; do not execute research.",
        packetSchema: output,
        signal: new AbortController().signal,
      });
      expect(result.packet.verdict).toBe("Good");
      expect(approvalPolicies).toContainEqual({policy:'never',source:'delegation'});
      expect(result.model.observed).toEqual({
        provider: "bharatcode",
        model: "deepseek-v4.1-flash",
        reasoningEffort: "max",
      });
      expect(ctx.agents.get(result.childId as any)).toBeUndefined();
      expect(requests[0]?.maxTokens).toBe(32_000);
      expect(ctx.conductorResearch.active(owner.id)).toBe(false);
    } finally {
      await ctx.fiber.dispose();
    }
  }, 5000);
});

it("reserves the owner during generic dispatch discovery so Research cannot overlap admission", async () => {
  const ctx = new Context();
  let began!: () => void, release!: () => void;
  const discovery = new Promise<void>((r) => (began = r)),
    hold = new Promise<void>((r) => (release = r));
  class Catalog extends LlmAdapter {
    override async listModels() {
      began();
      await hold;
      return [
        { provider: "bharatcode", id: "deepseek-v4.1-flash", name: "Flash" },
      ];
    }
    override async resolveModel(provider: string, model: string) {
      return {
        provider,
        id: model,
        name: model,
        context: { contextWindow: 1_000_000 },
        defaultMaxTokens: 32_000,
        reasoning: { efforts: [{ id: "max", name: "Max" }] },
      };
    }
    override async modelInfo() {
      return {
        context: { contextWindow: 1_000_000 },
        defaultMaxTokens: 32_000,
        reasoning: { efforts: [{ id: "max", name: "Max" }] },
      };
    }
    override async *stream(): AsyncIterable<StreamChunk> {
      yield { type: "finish", reason: { kind: "stop" } };
    }
  }
  try {
    await mountAgentLoopTestDependencies(ctx, {
      tools: { mode: "native" },
      workingDirectory: true,
    });
    await ctx.plugin(Subagents);
    await ctx.plugin(Spawn, { providerName: "spawn" });
    await ctx.plugin(Todo, { allowParallelInProgress: true });
    await ctx.plugin(Conductor, {
      chatMode: "",
      requireReview: false,
      subagentLlmProvider: "bharatcode",
      subagentModel: "deepseek-v4.1-flash",
      subagentReasoningEffort: "max",
    });
    const harness = await mountAgentLoopTestHarness(ctx);
    ctx.llm.registerAdapter(["codex", "bharatcode"], new Catalog());
    const owner = await harness.create(SessionId("race-owner"), {
      provider: "codex",
      model: "lead",
    });
    owner.session.append(
      "agent-preset/selected" as any,
      { agentPreset: "conductor" } as any,
    );
    const dispatch = ctx.tools.get("conductor_dispatch", owner)!;
    const generic = dispatch.execute(
      {
        objective: "Inspect transport",
        planOnly: true,
        plan: {
          summary: "one task",
          risk: "low",
          requiresConfirmation: false,
          tasks: [
            {
              id: "one",
              owner: "reader",
              title: "Read",
              role: "researcher",
              prompt: "Read",
              dependsOn: [],
              readOnly: true,
              writeScopes: [],
              model: {
                provider: "bharatcode",
                model: "deepseek-v4.1-flash",
                reasoningEffort: "max",
              },
            },
          ],
        },
      },
      { agent: owner, signal: new AbortController().signal } as any,
    );
    await discovery;
    owner.session.append(
      "agent-preset/selected" as any,
      { agentPreset: "research" } as any,
    );
    await expect(
      ctx.conductorResearch.runStage({
        agent: owner,
        stage: "subset",
        prompt: "research",
        packetSchema: output,
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/active/);
    release();
    expect(((await generic) as any).runId).toBeTruthy();
  } finally {
    release();
    await ctx.fiber.dispose();
  }
}, 5000);

it("native owner lease survives Conductor reload and blocks generic dispatch before Research restoration", async () => {
  const ctx = new Context();
  try {
    await mountAgentLoopTestDependencies(ctx, {
      tools: { mode: "native" },
      workingDirectory: true,
    });
    await ctx.plugin(Subagents);
    await ctx.plugin(Spawn, { providerName: "spawn" });
    await ctx.plugin(Todo, { allowParallelInProgress: true });
    // Test fixture supplies the awaited durability barrier; no provider is used.
    let flushes = 0;
    ctx.on("session/flush", () => {
      flushes++;
    });
    const config = { chatMode: "conductor", requireReview: false };
    let runtime = await ctx.plugin(Conductor, config);
    const harness = await mountAgentLoopTestHarness(ctx);
    const owner = await harness.create(SessionId("durable-owner"), {
      provider: "fixture",
      model: "unused",
    });
    owner.session.append(
      "agent-preset/selected" as any,
      { agentPreset: "conductor" } as any,
    );
    await ctx.conductorResearch.reserveRun({
      agent: owner,
      projectId: "pending-project",
      runId: "pending-run",
    });
    expect(flushes).toBeGreaterThan(0);
    expect(
      owner.session
        .snapshotEvents()
        .some((e) => e.type === ("plugin:conductor/research-lease" as any)),
    ).toBe(true);
    await runtime.dispose();
    runtime = await ctx.plugin(Conductor, config);
    // No Research adapter or project restore has run in this new bridge.
    const tool = ctx.tools.get("conductor_dispatch", owner)!;
    await expect(
      tool.execute(
        {
          objective: "Write while unresolved experiment owns this session",
          plan: {
            summary: "blocked before validation",
            risk: "low",
            requiresConfirmation: false,
            tasks: [],
          },
          executeWrites: true,
        },
        { agent: owner, signal: new AbortController().signal } as any,
      ),
    ).rejects.toThrow(/active background run/);
    const other = await harness.create(SessionId("unrelated-owner"), {
      provider: "fixture",
      model: "unused",
    });
    expect(ctx.conductorResearch.active(other.id)).toBe(false);
    await ctx.conductorResearch.releaseRun(
      owner.id,
      "not-the-run",
      "pending-project",
    );
    expect(ctx.conductorResearch.active(owner.id)).toBe(true);
    await ctx.conductorResearch.releaseRun(
      owner.id,
      "pending-run",
      "pending-project",
    );
    expect(ctx.conductorResearch.active(owner.id)).toBe(false);
    await runtime.dispose();
    await ctx.plugin(Conductor, config);
    expect(ctx.conductorResearch.active(owner.id)).toBe(false);
  } finally {
    await ctx.fiber.dispose();
  }
}, 5000);
