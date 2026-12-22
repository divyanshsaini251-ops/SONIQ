import type { ParsedLyrics } from '../types/lyrics';

export function TimingBadge({ lyrics }: { lyrics: ParsedLyrics }) {
  if (!lyrics.synced) return <span className="chip warn">Plain lyrics: no timing</span>;
  return lyrics.hasExactWordTiming
    ? <span className="chip ok">Word timing: exact</span>
    : <span className="chip warn">Word timing: estimated from line times</span>;
}
