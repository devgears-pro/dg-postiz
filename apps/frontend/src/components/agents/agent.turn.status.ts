import type { MessagesProps } from '@copilotkit/react-ui';

type AgentTurnMessage = MessagesProps['messages'][number];

export type AgentTurnStatus =
  | 'idle'
  | 'thinking'
  | 'running-tool'
  | 'waiting'
  | 'writing';

export const lastUserIndex = (messages: AgentTurnMessage[]): number => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') {
      return index;
    }
  }
  return -1;
};

export const turnToolIndex = (messages: AgentTurnMessage[]): number => {
  const lastUser = lastUserIndex(messages);
  if (lastUser < 0) {
    return 0;
  }
  return messages.slice(lastUser + 1).reduce((count, message) => {
    if (message.role !== 'assistant') {
      return count;
    }
    return count + (message.toolCalls?.length ?? 0);
  }, 0);
};

export const withTurnStep = (
  status: AgentTurnStatus,
  step: number,
  label: string
): string =>
  status === 'waiting' && step > 0 ? `${label} ${step}…` : label;

export const shouldRenderAssistantMessage = (
  message: AgentTurnMessage,
  hasGenerativeUi: boolean
): boolean =>
  message.role !== 'assistant' ||
  Boolean(message.content?.trim()) ||
  hasGenerativeUi;

const hasToolResult = (
  messages: AgentTurnMessage[],
  toolCallId: string
): boolean =>
  messages.some(
    (message) => message.role === 'tool' && message.toolCallId === toolCallId
  );

export function deriveAgentTurnStatus(
  messages: AgentTurnMessage[],
  isLoading: boolean
): AgentTurnStatus {
  if (!isLoading) {
    return 'idle';
  }

  const last = messages[messages.length - 1];
  if (!last) {
    return 'thinking';
  }
  if (last.role === 'assistant') {
    if (last.content?.trim()) {
      return 'writing';
    }
    const pendingToolCall = last.toolCalls?.some(
      (call) => !hasToolResult(messages, call.id)
    );
    return pendingToolCall ? 'running-tool' : 'thinking';
  }
  if (last.role === 'tool') {
    return 'waiting';
  }
  return 'thinking';
}
