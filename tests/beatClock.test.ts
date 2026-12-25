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

  const TEMPOS = [95, 100, 110, 120, 128, 140, 150, 165];
  for (const from of TEMPOS) {
    it(`follows a change from ${from} BPM to any other tempo`, () => {
      for (const to of TEMPOS.filter((bpm) => bpm !== from)) {
        const clock = new BeatClock();
        const change = 20;
        const period = 60 / to;
        let kick = 0;
        let flashes = 0;
        let worst = 0;
        for (let f = 1; f < 60 * 40; f++) {
          const t = f / 60;
          const due = kick * 60 / from < change ? kick * 60 / from : change + (kick - Math.ceil(change * from / 60)) * period;
          const hit = t >= due;
          if (hit) kick++;
          if (clock.tick(1 / 60, hit, 0) && t > change + 8) {
            flashes++;
            worst = Math.max(worst, Math.abs(t - change - Math.round((t - change) / period) * period));
          }
        }
        expect(worst, `${from} to ${to}`).toBeLessThan(0.05);
        expect(flashes, `${from} to ${to}`).toBeGreaterThanOrEqual(Math.floor(12 / period) - 1);
      }
    });
  }
});
