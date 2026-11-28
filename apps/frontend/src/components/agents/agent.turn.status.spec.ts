import { describe, expect, it } from 'vitest';
import type { MessagesProps } from '@copilotkit/react-ui';
import {
  deriveAgentTurnStatus,
  shouldRenderAssistantMessage,
} from './agent.turn.status';

type ChatMessage = MessagesProps['messages'][number];

const userMessage: ChatMessage = {
  id: 'user-1',
  role: 'user',
  content: 'Delete the scheduled post',
};

const runningToolMessage: ChatMessage = {
  id: 'assistant-1',
  role: 'assistant',
  toolCalls: [
    {
      id: 'tool-call-1',
      type: 'function',
      function: { name: 'customToolX', arguments: '{}' },
    },
  ],
};

const stepWithToolCallsMessage: ChatMessage = {
  id: 'assistant-step',
  role: 'assistant',
  content: 'Checking the scheduled posts.',
  toolCalls: [
    {
      id: 'tool-call-2',
      type: 'function',
      function: { name: 'postsListTool', arguments: '{}' },
    },
  ],
};

const toolResultMessage: ChatMessage = {
  id: 'tool-result-1',
  role: 'tool',
  toolCallId: 'tool-call-1',
  content: 'done',
};

const writingMessage: ChatMessage = {
  id: 'assistant-2',
  role: 'assistant',
  content: 'The post is deleted.',
};

const emptyAssistantMessage: ChatMessage = {
  id: 'assistant-empty',
  role: 'assistant',
};

const generativeAssistantMessage: ChatMessage = {
  id: 'assistant-generative',
  role: 'assistant',
  generativeUI: () => 'generated',
};

describe('agent turn status', () => {
  it('[TC-2-32-1] derives generic statuses without tool names', () => {
    const thinking = deriveAgentTurnStatus([userMessage], true);
    const runningTool = deriveAgentTurnStatus(
      [userMessage, runningToolMessage],
      true
    );
    const waiting = deriveAgentTurnStatus(
      [userMessage, runningToolMessage, toolResultMessage],
      true
    );
    const writing = deriveAgentTurnStatus([userMessage, writingMessage], true);
    const idle = deriveAgentTurnStatus([userMessage, writingMessage], false);

    expect(thinking).toBe('thinking');
    expect(runningTool).toBe('running-tool');
    expect(waiting).toBe('waiting');
    expect(writing).toBe('writing');
    expect(idle).toBe('idle');
  });

  it('[TC-2-32-4] hides intermediate tool steps', () => {
    expect(shouldRenderAssistantMessage(emptyAssistantMessage, false)).toBe(
      false
    );
    expect(shouldRenderAssistantMessage(runningToolMessage, false)).toBe(false);
    expect(shouldRenderAssistantMessage(stepWithToolCallsMessage, false)).toBe(
      false
    );
    expect(shouldRenderAssistantMessage(writingMessage, false)).toBe(true);
    expect(
      shouldRenderAssistantMessage(generativeAssistantMessage, true)
    ).toBe(true);
    expect(shouldRenderAssistantMessage(userMessage, false)).toBe(true);
  });
});
