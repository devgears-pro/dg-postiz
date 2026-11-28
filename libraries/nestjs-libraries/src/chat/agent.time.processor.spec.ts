import { MessageList } from '@mastra/core/agent/message-list';
import {
  createProcessorSendSignal,
  type ProcessInputStepArgs,
} from '@mastra/core/processors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentTimeProcessor } from './agent.time.processor';

const processor = new AgentTimeProcessor();

const buildArgs = (
  stepNumber: number,
  state: Record<string, unknown>,
  sendSignal?: ProcessInputStepArgs['sendSignal']
) => ({ stepNumber, state, sendSignal } as unknown as ProcessInputStepArgs);

describe('AgentTimeProcessor', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[TC-2-27-2] adds a transient current-time reminder to the model input', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T21:34:56Z'));
    const messageList = new MessageList();
    messageList.add(
      { role: 'user', content: 'Schedule a post for tomorrow' },
      'input'
    );
    const sendSignal = createProcessorSendSignal({ messageList });
    const state: Record<string, unknown> = {};

    await processor.processInputStep(buildArgs(0, state, sendSignal));

    const last = messageList.get.all.prompt().at(-1);
    const text = (
      (last?.content as Array<{ type: string; text?: string }>) ?? []
    )
      .map((part) => part.text ?? '')
      .join('');
    const stored = messageList.get.all.db().at(-1);
    const metadata = stored?.content.metadata as
      | { signal?: { transient?: boolean } }
      | undefined;

    expect(text).toContain('<system-reminder type="current-time">');
    expect(text).toMatch(/Now \(UTC\): 2026-11-26 21:34:56/);
    expect(text).not.toContain('Use it to resolve');
    expect(text.split('<system-reminder type="current-time">')).toHaveLength(2);
    expect(metadata?.signal?.transient).toBe(true);
  });

  it('[TC-2-27-3] refreshes the time signal only after ten minutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T21:34:56Z'));
    const messageList = new MessageList();
    messageList.add({ role: 'user', content: 'Schedule a post' }, 'input');
    const sendSignal = createProcessorSendSignal({ messageList });
    const state: Record<string, unknown> = {};

    await processor.processInputStep(
      buildArgs(0, state, sendSignal)
    );
    messageList.add({ role: 'assistant', content: 'step one' }, 'response');
    vi.setSystemTime(new Date('2026-11-26T21:35:56Z'));
    await processor.processInputStep(
      buildArgs(1, state, sendSignal)
    );

    const before = messageList.get.all.prompt();
    const serializedBefore = JSON.stringify(before);

    expect(serializedBefore.split('current-time')).toHaveLength(2);
    expect(serializedBefore).toContain('Now (UTC): 2026-11-26 21:34:56');
    expect(serializedBefore).not.toContain('Now (UTC): 2026-11-26 21:35:56');
    expect(JSON.stringify(before.at(-1))).toContain(
      'Now (UTC): 2026-11-26 21:34:56'
    );

    messageList.add({ role: 'assistant', content: 'step two' }, 'response');
    vi.setSystemTime(new Date('2026-11-26T21:45:56Z'));
    await processor.processInputStep(
      buildArgs(2, state, sendSignal)
    );

    const after = messageList.get.all.prompt();
    const serialized = JSON.stringify(after);

    expect(serialized.split('current-time')).toHaveLength(2);
    expect(serialized).not.toContain('2026-11-26 21:34:56');
    expect(JSON.stringify(after.at(-1))).toContain(
      'Now (UTC): 2026-11-26 21:45:56'
    );
  });
});
