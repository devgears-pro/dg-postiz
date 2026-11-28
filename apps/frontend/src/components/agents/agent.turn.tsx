'use client';

import React, {
  createContext,
  ReactNode,
  useContext,
  useMemo,
} from 'react';
import type { RenderMessageProps } from '@copilotkit/react-ui';
import { useCopilotChatInternal } from '@copilotkit/react-core';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { AgentTurnNotice, turnNotice } from './agent.turn.notice';
import {
  AgentTurnStatus,
  deriveAgentTurnStatus,
  hasLaterToolStep,
  lastUserIndex,
  shouldRenderAssistantMessage,
} from './agent.turn.status';

type AgentTurnContextValue = {
  status: AgentTurnStatus;
  notice: AgentTurnNotice;
};

const AgentTurnContext = createContext<AgentTurnContextValue>({
  status: 'idle',
  notice: null,
});

export const AgentTurnProvider = ({
  maxSteps,
  children,
}: {
  maxSteps: number;
  children: ReactNode;
}) => {
  const { messages, isLoading } = useCopilotChatInternal();
  const status = deriveAgentTurnStatus(messages, isLoading);
  const notice = isLoading ? null : turnNotice(messages, maxSteps);
  const value = useMemo(() => ({ status, notice }), [status, notice]);

  return (
    <AgentTurnContext.Provider value={value}>
      {children}
    </AgentTurnContext.Provider>
  );
};

const STATUS_LABELS: Record<
  Exclude<AgentTurnStatus, 'idle'>,
  [key: string, fallback: string]
> = {
  thinking: ['agent_status_thinking', 'Thinking...'],
  'running-tool': ['agent_status_running_tool', 'Running an action...'],
  waiting: ['agent_status_waiting', 'Waiting for the result...'],
  writing: ['agent_status_writing', 'Writing...'],
};

const TurnStatus = ({ status }: { status: AgentTurnStatus }) => {
  const t = useT();
  if (status === 'idle') {
    return null;
  }
  const [key, fallback] = STATUS_LABELS[status];

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="agent-turn-status"
      className="flex h-[30px] w-[200px] shrink-0 items-center gap-2 text-[13px] opacity-70"
    >
      <span
        aria-hidden="true"
        className="inline-block h-[12px] w-[12px] animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
      />
      <span>{t(key, fallback)}</span>
    </div>
  );
};

const TurnNotice = () => {
  const t = useT();

  return (
    <div
      role="status"
      data-testid="agent-turn-limit-notice"
      className="shrink-0 text-[13px] italic opacity-70"
    >
      {t(
        'agent_turn_limit',
        'The step limit was reached. The answer may be incomplete.'
      )}
    </div>
  );
};

export const AgentTurnFooter = () => {
  const { status, notice } = useContext(AgentTurnContext);
  return notice ? <TurnNotice /> : <TurnStatus status={status} />;
};

const renderMessage = (props: RenderMessageProps) => {
  const {
    message,
    messages,
    inProgress,
    index,
    isCurrentMessage,
    AssistantMessage,
    UserMessage,
    ImageRenderer,
    onRegenerate,
    onCopy,
    onThumbsUp,
    onThumbsDown,
    messageFeedback,
    markdownTagRenderers,
  } = props;

  if (message.role === 'user') {
    if (!UserMessage || !ImageRenderer) {
      return null;
    }
    return (
      <UserMessage
        key={index}
        rawData={message}
        message={message}
        ImageRenderer={ImageRenderer}
      />
    );
  }

  if (message.role === 'assistant') {
    if (!AssistantMessage) {
      return null;
    }
    const generativeUI = message.generativeUI?.();
    const lastUser = lastUserIndex(messages);
    const isCurrentTurnRunning =
      inProgress && lastUser >= 0 && index > lastUser;
    if (
      !shouldRenderAssistantMessage(
        message,
        Boolean(generativeUI),
        hasLaterToolStep(messages, index),
        isCurrentTurnRunning
      )
    ) {
      return null;
    }
    return (
      <AssistantMessage
        key={index}
        subComponent={generativeUI}
        rawData={message}
        message={message}
        messages={messages}
        isLoading={inProgress && isCurrentMessage && !message.content}
        isGenerating={
          inProgress && isCurrentMessage && Boolean(message.content)
        }
        isCurrentMessage={isCurrentMessage}
        onRegenerate={() => onRegenerate?.(message.id)}
        onCopy={onCopy}
        onThumbsUp={onThumbsUp}
        onThumbsDown={onThumbsDown}
        feedback={messageFeedback?.[message.id] || null}
        markdownTagRenderers={markdownTagRenderers}
        ImageRenderer={ImageRenderer}
      />
    );
  }

  return null;
};

export const AgentRenderMessage = (props: RenderMessageProps) =>
  renderMessage(props);
