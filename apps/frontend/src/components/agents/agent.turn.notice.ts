import type { MessagesProps } from '@copilotkit/react-ui';
import { lastUserIndex } from './agent.turn.status';

type AgentTurnMessage = MessagesProps['messages'][number];

export type AgentTurnNotice = 'limit' | null;

const turnSteps = (messages: AgentTurnMessage[]): number =>
  messages.reduce((steps, message) => {
    if (message.role !== 'assistant') {
      return steps;
    }
    if (message.content?.trim()) {
      return steps + 1;
    }
    return steps + (message.toolCalls?.length ?? 0);
  }, 0);

export function turnNotice(
  messages: AgentTurnMessage[],
  maxSteps: number
): AgentTurnNotice {
  const lastUser = lastUserIndex(messages);
  if (lastUser < 0) {
    return null;
  }

  const turn = messages.slice(lastUser + 1);
  return maxSteps > 0 && turnSteps(turn) >= maxSteps ? 'limit' : null;
}
