import { describe, expect, it } from 'vitest';
import { MacroRecorder, replayMacroSteps } from '../src/renderer/utils/macro-engine';

describe('macro-engine', () => {
  it('records inputs and delays in order and replays them accurately', async () => {
    const rec = new MacroRecorder();
    rec.start();
    rec.recordInput('ls ', 1000);
    rec.recordInput('-la', 1050);
    rec.recordInput('\r', 1080);
    rec.recordInput('uname -a\r', 1400);
    const steps = rec.stop();

    expect(steps).toEqual([
      { type: 'input', data: 'ls -la' },
      { type: 'input', data: '\r' },
      { type: 'delay', ms: 320 },
      { type: 'input', data: 'uname -a\r' }
    ]);

    const sent: string[] = [];
    const waited: number[] = [];
    await replayMacroSteps(
      steps,
      (d) => sent.push(d),
      async (ms) => {
        waited.push(ms);
      }
    );

    expect(sent).toEqual(['ls -la', '\r', 'uname -a\r']);
    expect(waited).toEqual([320]);
  });
});
