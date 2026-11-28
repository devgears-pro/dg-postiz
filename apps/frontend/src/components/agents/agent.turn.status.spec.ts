import { describe, expect, it } from 'vitest';
import type { MessagesProps } from '@copilotkit/react-ui';
import {
  deriveAgentTurnStatus,
  hasLaterToolStep,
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

const stepTextMessage: ChatMessage = {
  id: 'assistant-step-text',
  role: 'assistant',
  content: 'Checking the scheduled posts.',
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

const generativeToolCallMessage: ChatMessage = {
  id: 'assistant-generative-tool',
  role: 'assistant',
  toolCalls: [
    {
      id: 'tool-call-3',
      type: 'function',
      function: { name: 'manualPosting', arguments: '{}' },
    },
  ],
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
    expect(
      shouldRenderAssistantMessage(emptyAssistantMessage, false, false, false)
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(runningToolMessage, false, false, false)
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(
        stepWithToolCallsMessage,
        false,
        false,
        false
      )
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(stepTextMessage, false, true, false)
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(stepTextMessage, false, false, true)
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(stepTextMessage, false, false, false)
    ).toBe(true);
    expect(
      shouldRenderAssistantMessage(writingMessage, false, false, true)
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(writingMessage, false, false, false)
    ).toBe(true);
    expect(
      shouldRenderAssistantMessage(
        generativeAssistantMessage,
        true,
        false,
        true
      )
    ).toBe(true);
    expect(
      shouldRenderAssistantMessage(
        generativeToolCallMessage,
        true,
        false,
        true
      )
    ).toBe(true);
    expect(
      shouldRenderAssistantMessage(
        generativeToolCallMessage,
        true,
        true,
        false
      )
    ).toBe(false);
    expect(
      shouldRenderAssistantMessage(userMessage, false, false, true)
    ).toBe(true);

    const welcomeMessage: ChatMessage = {
      id: 'assistant-welcome',
      role: 'assistant',
      content: 'Hello',
    };
    const nextUserMessage: ChatMessage = {
      id: 'user-2',
      role: 'user',
      content: 'Next message',
    };
    const messages = [
      welcomeMessage,
      userMessage,
      stepTextMessage,
      runningToolMessage,
      toolResultMessage,
      writingMessage,
      nextUserMessage,
    ];

    expect(hasLaterToolStep(messages, 0)).toBe(false);
    expect(hasLaterToolStep(messages, 2)).toBe(true);
    expect(hasLaterToolStep(messages, 5)).toBe(false);
  });
});
