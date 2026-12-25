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
    // Fold every gap into one beat (about 92–170 BPM) and take the most common.
    const gaps: number[] = [];
    this.hits.forEach((a, i) => this.hits.slice(i + 1, i + 5).forEach((b) => {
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
    if (best.length >= 6 && best.length > gaps.length * 0.5) {
      this.period = best.reduce((a, b) => a + b, 0) / best.length;
      this.next = t + this.period;
      this.heard = t;
      this.misses = 0;
    }
  }
}
