import type { ProcessInputStepArgs, Processor } from '@mastra/core/processors';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

type AgentTimeStepInput = Pick<ProcessInputStepArgs, 'sendSignal' | 'state'>;

export class AgentTimeProcessor implements Processor {
  readonly id = 'agent-time';

  async processInputStep({
    sendSignal,
    state,
  }: AgentTimeStepInput): Promise<void> {
    if (!sendSignal) {
      return;
    }

    const now = dayjs.utc();
    const nowTime = now.format('YYYY-MM-DD HH:mm:ss');
    const storedAt = state.lastSignalAt;
    const storedTime = state.lastSignalTime;
    const keepTime =
      typeof storedAt === 'number' &&
      typeof storedTime === 'string' &&
      now.valueOf() - storedAt < REFRESH_INTERVAL_MS;
    const currentTime = keepTime ? storedTime : nowTime;

    await sendSignal({
      id: 'agent-time',
      type: 'reactive',
      contents: `Now (UTC): ${currentTime}.`,
      attributes: { type: 'current-time' },
      transient: true,
    });

    if (!keepTime) {
      state.lastSignalAt = now.valueOf();
      state.lastSignalTime = nowTime;
    }
  }
}
