import { expect, it } from "vitest";
import { Context } from "@deepseek-ai/cordis";
import { SessionId } from "@deepseek-ai/dsh-session";
import { defineTool } from "@deepseek-ai/dsh-tools";
import {
  LlmAdapter,
  ToolCallId,
  createUserMessage,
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
import * as Conductor from "../src/index.js";

for (const preset of ["standard", "ptc", "conductor", "research"])
  it(`scopes orchestration prompt and direct delegation guard for ${preset}`, async () => {
    const ctx = new Context();
    const requests: GenerateOptions[] = [];
    class Adapter extends LlmAdapter {
      override async resolveModel(provider: string, model: string) {
        return { provider, id: model, name: model };
      }
      override async *stream(
        options: GenerateOptions,
      ): AsyncIterable<StreamChunk> {
        requests.push(options);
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
        chatMode: "conductor",
        mode: "off",
        orchestratorProvider: "fixture",
        orchestratorModel: "configured-lead",
      } as Conductor.ConfigValues);
      const harness = await mountAgentLoopTestHarness(ctx);
      ctx.llm.registerAdapter(["fixture"], new Adapter());
      const parent = await harness.create(SessionId("mode-" + preset), {
        provider: "fixture",
        model: "lead",
      });
      parent.session.append(
        "agent-preset/selected" as never,
        { agentPreset: preset } as never,
      );
      parent.followup(
        createUserMessage({
          content: [{ type: "text", text: "hello" }],
          source: { kind: "user" },
        }),
      );
      await parent.whenIdle();
      expect(requests.length).toBe(1);
      expect(requests[0].model).toBe(preset === "conductor" ? "configured-lead" : "lead");
      if (preset === "conductor")
        expect(JSON.stringify(requests[0])).toContain(
          "Automatic orchestration",
        );
      if (preset !== "conductor")
        expect(JSON.stringify(requests[0])).not.toContain(
          "Automatic orchestration",
        );
      // Execute the real tool guard without starting children: non-Conductor reaches missing-tool resolution.
      ctx.tools.register(
        defineTool({
          name: "subagent",
          description: "fixture",
          parameters: {},
          output: {
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {},
            },
          },
          execute: async () => ({}),
        }),
      );
      const result = await ctx.tools.execute({
        calls: [{ type: "tool-call", id: ToolCallId("guard"), name: "subagent", arguments: "{}" }],
        agent: parent,
        signal: new AbortController().signal,
      });
      expect(JSON.stringify(result).includes("Conductor owns delegation")).toBe(
        preset === "conductor",
      );
    } finally {
      await ctx.fiber.dispose();
    }
  });

it("excludes Research planning guards even with legacy unscoped Conductor settings", async () => {
  const ctx = new Context();
  const requests: GenerateOptions[] = [];
  class Adapter extends LlmAdapter {
    override async resolveModel(provider: string, model: string) {
      return { provider, id: model, name: model };
    }
    override async *stream(
      options: GenerateOptions,
    ): AsyncIterable<StreamChunk> {
      requests.push(options);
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
      mode: "auto",
      minComplexityScore: 1,
      maxPlanningReminders: 0,
    } as Conductor.ConfigValues);
    const harness = await mountAgentLoopTestHarness(ctx);
    ctx.llm.registerAdapter(["fixture"], new Adapter());
    const parent = await harness.create(SessionId("legacy-research-guard"), {
      provider: "fixture",
      model: "lead",
    });
    parent.session.append(
      "agent-preset/selected" as never,
      { agentPreset: "research" } as never,
    );
    parent.followup(
      createUserMessage({
        content: [
          {
            type: "text",
            text: "Implement the research project code and review tests",
          },
        ],
        source: { kind: "user" },
      }),
    );
    await parent.whenIdle();
    ctx.tools.register(
      defineTool({
        name: "research_status",
        description: "fixture",
        parameters: {},
        output: {
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {},
          },
        },
        execute: async () => ({}),
      }),
    );
    const result = await ctx.tools.execute({
      calls: [{ type: "tool-call", id: ToolCallId("research-read"), name: "research_status", arguments: "{}" }],
      agent: parent,
      signal: new AbortController().signal,
    });
    expect(JSON.stringify(result)).not.toContain("Save an assigned plan");
    expect(JSON.stringify(requests)).not.toContain("Automatic orchestration");
  } finally {
    await ctx.fiber.dispose();
  }
});
