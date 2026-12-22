import type { MacroStep } from '../../shared/types';

export class MacroRecorder {
  private steps: MacroStep[] = [];
  private lastTimestamp = 0;
  private active = false;

  start(): void {
    this.steps = [];
    this.lastTimestamp = Date.now();
    this.active = true;
  }

  isRecording(): boolean {
    return this.active;
  }

  recordInput(data: string, now = Date.now()): void {
    if (!this.active || !data) return;
    const elapsed = now - this.lastTimestamp;
    if (this.steps.length > 0 && elapsed >= 150) {
      this.steps.push({ type: 'delay', ms: Math.min(elapsed, 5000) });
    }
    const prev = this.steps[this.steps.length - 1];
    if (prev && prev.type === 'input' && prev.data !== undefined && !data.includes('\r') && !prev.data.includes('\r')) {
      prev.data += data;
    } else {
      this.steps.push({ type: 'input', data });
    }
    this.lastTimestamp = now;
  }

  stop(): MacroStep[] {
    this.active = false;
    return [...this.steps];
  }
}

export async function replayMacroSteps(
  steps: MacroStep[],
  sendFn: (data: string) => void,
  waitFn: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
): Promise<void> {
  for (const step of steps) {
    if (step.type === 'delay' && step.ms && step.ms > 0) {
      await waitFn(step.ms);
    } else if (step.type === 'input' && step.data) {
      sendFn(step.data);
    }
  }
}
