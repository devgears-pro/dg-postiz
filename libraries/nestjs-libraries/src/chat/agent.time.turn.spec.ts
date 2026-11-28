import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { createTool } from '@mastra/core/tools';
import { Memory } from '@mastra/memory';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', async () => {
  const { InMemoryStore } = await import('@mastra/core/storage');
  return { pStore: new InMemoryStore() };
});

import { renderAgentInstructions } from './agent.prompt';
import { AgentHistoryProcessor } from './agent.history.processor';
import { AgentTimeProcessor } from './agent.time.processor';
import { AGENT_MEMORY_OPTIONS, AGENT_WORKING_MEMORY } from './load.tools.service';

const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };

const textResponse = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: 'stop' as const,
  usage,
  warnings: [],
  request: {},
  response: undefined,
  stream: new ReadableStream(),
});

const toolCallResponse = (call: number) => ({
  content: [
    {
      type: 'tool-call' as const,
      toolCallId: `call-${call}`,
      toolName: 'echo',
      input: '{"value":"hello"}',
    },
  ],
  finishReason: 'tool-calls' as const,
  usage,
  warnings: [],
  request: {},
  response: undefined,
  stream: new ReadableStream(),
});

const echoTool = createTool({
  id: 'echo',
  description: 'Echo the input',
  inputSchema: z.object({ value: z.string() }),
  execute: async ({ value }) => ({ echoed: value }),
});


const instructions = renderAgentInstructions({
  prompt: 'Base instructions',
  ui: false,
});

const createModel = () =>
  new MastraLanguageModelV2Mock({
    provider: 'test',
    modelId: 'test',
    doGenerate: {
      content: [{ type: 'text', text: 'ok' }],
      finishReason: 'stop',
      usage: { inputTokens: 10, outputTokens: 1, totalTokens: 11 },
      warnings: [],
      request: {},
      response: undefined,
      stream: new ReadableStream(),
    },
  });

const createAgent = (model: MastraLanguageModelV2Mock) =>
  new Agent({
    id: 'postiz',
    name: 'postiz',
    instructions,
    inputProcessors: [new AgentTimeProcessor()],
    model,
    memory: new Memory({ storage: new InMemoryStore() }),
  });

const count = (value: string, marker: string) => value.split(marker).length - 1;

describe('AgentTimeProcessor turns', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[TC-2-27-4] keeps the prompt prefix stable and refreshes time after a pause', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-26T21:34:56Z'));
    const model = createModel();
    const agent = createAgent(model);

    await agent.generate('Schedule a post for tomorrow', {
      memory: { thread: 'thread-1', resource: 'org-1' },
    });
    vi.setSystemTime(new Date('2026-11-26T21:45:56Z'));
    await agent.generate('And one next week', {
      memory: { thread: 'thread-1', resource: 'org-1' },
    });

    const [first, second] = model.doGenerateCalls.map((call) => call.prompt);
    const promptText = (prompt: unknown) =>
      JSON.stringify(prompt).replaceAll('\\"', '"');
    const firstTurn = promptText(first);
    const secondTurn = promptText(second);
    const marker = '<system-reminder type="current-time">';

    expect(first[0]).toEqual(second[0]);
    expect(JSON.stringify(first[0])).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(count(firstTurn, marker)).toBe(1);
    expect(count(secondTurn, marker)).toBe(1);
    expect(firstTurn).toContain('Current time (UTC): 2026-11-26 21:34:56');
    expect(secondTurn).toContain('Current time (UTC): 2026-11-26 21:45:56');
    expect(secondTurn).not.toContain('2026-11-26 21:34:56');
    expect(second.slice(0, first.length - 1)).toEqual(first.slice(0, -1));
  });

  it('[TC-2-27-10] keeps a multitool turn as the prefix of the next turn', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-26T21:34:56Z'));
    let calls = 0;
    const model = new MastraLanguageModelV2Mock({
      provider: 'test',
      modelId: 'test',
      doGenerate: async () => {
        calls += 1;
        return calls === 1 ? toolCallResponse(calls) : textResponse('done');
      },
    });
    const memory = new Memory({
      storage: new InMemoryStore(),
      options: {
        generateTitle: false,
        workingMemory: AGENT_WORKING_MEMORY,
        ...AGENT_MEMORY_OPTIONS,
      },
    });
    await memory.updateWorkingMemory({
      threadId: 'thread-1',
      resourceId: 'org-1',
      workingMemory: JSON.stringify({ proverbs: ['stored-proverb'] }),
    });
    const memoryStore = await memory.storage.getStore('memory');
    if (!memoryStore) {
      throw new Error('memory store is unavailable');
    }
    const agent = new Agent({
      id: 'postiz',
      name: 'postiz',
      instructions,
      inputProcessors: [
        new AgentHistoryProcessor(memoryStore),
        new AgentTimeProcessor(),
      ],
      model,
      memory,
      tools: { echo: echoTool },
    });

    await agent.generate('Schedule a post for tomorrow', {
      memory: { thread: 'thread-1', resource: 'org-1' },
    });
    vi.setSystemTime(new Date('2026-11-26T21:36:56Z'));
    await agent.generate('And one next week', {
      memory: { thread: 'thread-1', resource: 'org-1' },
    });

    const prompts = model.doGenerateCalls.map((call) => call.prompt);
    const firstTurnLast = prompts[1];
    const secondTurnFirst = prompts[2];
    const marker = 'current-time';
    const plain = (prompt: typeof firstTurnLast) =>
      prompt.map((message) => ({
        role: message.role,
        content: Array.isArray(message.content)
          ? message.content.map((part) =>
              part.type === 'text' ? part.text : part.type
            )
          : message.content,
      }));

    expect(JSON.stringify(firstTurnLast.at(-1))).toContain(marker);
    expect(JSON.stringify(secondTurnFirst.at(-1))).toContain(marker);
    expect(
      plain(secondTurnFirst.slice(0, firstTurnLast.length - 1))
    ).toEqual(plain(firstTurnLast.slice(0, -1)));
  });
});
