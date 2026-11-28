import type { MessagesProps } from '@copilotkit/react-ui';

export type AgentTurnMessage = MessagesProps['messages'][number];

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

export const shouldRenderAssistantMessage = (
  message: AgentTurnMessage,
  hasGenerativeUi: boolean,
  hasLaterToolStep: boolean,
  isCurrentTurnRunning: boolean
): boolean =>
  message.role !== 'assistant' ||
  (!hasLaterToolStep &&
    (hasGenerativeUi ||
      (!isCurrentTurnRunning &&
        !message.toolCalls?.length &&
        Boolean(message.content?.trim()))));

export const hasLaterToolStep = (
  messages: AgentTurnMessage[],
  index: number
): boolean => {
  for (let next = index + 1; next < messages.length; next += 1) {
    const message = messages[next];
    if (message.role === 'user') {
      return false;
    }
    if (
      message.role === 'tool' ||
      (message.role === 'assistant' && Boolean(message.toolCalls?.length))
    ) {
      return true;
    }
  }
  return false;
};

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
