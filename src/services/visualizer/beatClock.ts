/** Learns the tempo from detected hits, then keeps time itself so lights land on the beat. */
export class BeatClock {
  private now = 0;
  private hits: number[] = [];
  private period = 0;
  private next = 0;
  private heard = 0;
  private misses = 0;

  /** Call once per frame. `offset` is in seconds; negative fires earlier. True on a beat. */
  tick(dt: number, hit: boolean, offset: number): boolean {
    this.now += dt;
    if (hit) this.learn();
    // A breakdown: stop keeping time until the kick returns.
    if (this.period && this.now - this.heard > this.period * 4.5) {
      this.period = 0;
      this.hits = [];
    }
    if (!this.period) return hit;
    if (this.now < this.next + offset) return false;
    this.next += this.period;
    return true;
  }

  private learn() {
    const t = this.now;
    this.hits = [...this.hits.slice(-15), t];
    if (this.period) {
      // A new song: the latest hits agree on another tempo (half or double is the same one).
      const latest = this.hits.slice(-10);
      const heard = findPeriod(latest);
      const octaves = heard ? Math.log2(heard / this.period) : 0;
      if (Math.abs(octaves - Math.round(octaves)) > 0.06) {
        this.hits = latest;
        this.lock(heard);
        return;
      }
      const beats = Math.round((t - this.next) / this.period);
      const error = t - this.next - beats * this.period;
      if (Math.abs(error) < this.period * 0.2) {
        this.next += error * 0.25;
        this.period += error * 0.03;
        this.heard = t;
        this.misses = 0;
      } else if (++this.misses >= 6) {
        this.period = 0;
      }
      return;
    }
    const period = findPeriod(this.hits);
    if (period) this.lock(period);
  }

  private lock(period: number) {
    this.period = period;
    this.next = this.now + period;
    this.heard = this.now;
    this.misses = 0;
  }
}

/** Seconds per beat that most of the hits agree on, or 0 when they don't. */
function findPeriod(hits: number[]): number {
  // Fold every gap into one beat (about 92–170 BPM) and take the most common.
  const gaps: number[] = [];
  hits.forEach((a, i) => hits.slice(i + 1, i + 5).forEach((b) => {
    let g = b - a;
    while (g > 0.65) g /= 2;
    while (g < 0.325) g *= 2;
    gaps.push(g);
  }));
  let best: number[] = [];
  for (const g of gaps) {
    const near = gaps.filter((x) => Math.abs(x - g) < 0.02);
    if (near.length > best.length) best = near;
  }
  if (best.length < 6 || best.length <= gaps.length * 0.5) return 0;
  return best.reduce((a, b) => a + b, 0) / best.length;
}
