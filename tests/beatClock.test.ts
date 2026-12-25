import { describe, expect, it } from 'vitest';
import { BeatClock } from '../src/services/visualizer/beatClock';

describe('BeatClock', () => {
  it('stays on a 138 BPM kick even when hits are missed', () => {
    const clock = new BeatClock();
    const period = 60 / 138;
    const errors: number[] = [];
    let kick = 0;
    for (let f = 1; f < 60 * 20; f++) {
      const t = f / 60;
      let hit = false;
      if (t >= kick * period) {
        hit = kick % 5 !== 4;
        kick++;
      }
      if (clock.tick(1 / 60, hit, 0) && t > 8) errors.push(Math.abs(t - Math.round(t / period) * period));
    }
    expect(errors.length).toBeGreaterThanOrEqual(26);
    expect(Math.max(...errors)).toBeLessThan(0.05);
  });
});
