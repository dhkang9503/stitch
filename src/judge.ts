import { beatSeconds, type Cue, type Direction, rhythm } from './pattern';

export type Grade = 'perfect' | 'good' | 'miss';
export type Gesture = { kind: 'tap' } | { kind: 'swipe'; direction?: Direction };
export type StitchQuality = 'empty' | 'loose' | 'good' | 'perfect';

export interface Judgment {
  grade: Grade;
  beat: number;
  deltaMs: number;
}

export interface Score {
  accuracy: number;
  combo: number;
  maxCombo: number;
  points: number;
  perfect: number;
  good: number;
  miss: number;
}

const epsilonMs = 1e-6;

export function timingGrade(deltaMs: number): Grade {
  const error = Math.abs(deltaMs);
  if (error <= rhythm.perfectMs + epsilonMs) return 'perfect';
  if (error <= rhythm.goodMs + epsilonMs) return 'good';
  return 'miss';
}

export class Judge {
  readonly judgments: (Judgment | undefined)[];
  readonly score: Score = { accuracy: 0, combo: 0, maxCombo: 0, points: 0, perfect: 0, good: 0, miss: 0 };
  private nextCommit = 0;

  constructor(readonly cues: readonly Cue[]) {
    this.judgments = new Array(cues.length).fill(undefined);
  }

  target(time: number) {
    if (time < rhythm.goodMs / -1000 - epsilonMs / 1000) return;
    const beat = Math.floor(time / beatSeconds + 0.5);
    return this.cues[beat] ? { beat, cue: this.cues[beat] } : undefined;
  }

  input(time: number, gesture: Gesture): Judgment | undefined {
    const target = this.target(time);
    if (!target || this.judgments[target.beat]) return;
    const { beat, cue } = target;
    const deltaMs = (time - cue.time) * 1000;
    const matches = cue.kind === 'tap'
      ? gesture.kind === 'tap'
      : gesture.kind === 'swipe' && gesture.direction === cue.direction;
    return this.set({ grade: matches ? timingGrade(deltaMs) : 'miss', beat, deltaMs });
  }

  advance(time: number): Judgment[] {
    const expired: Judgment[] = [];
    const deadlineMs = rhythm.goodMs + rhythm.dispatchGraceMs;
    while (this.nextCommit < this.cues.length) {
      const beat = this.nextCommit;
      const ageMs = (time - this.cues[beat].time) * 1000;
      if (ageMs <= deadlineMs) break;
      expired.push(this.set({ grade: 'miss', beat, deltaMs: ageMs }));
    }
    return expired;
  }

  nextCue(time: number) {
    const endWindow = rhythm.goodMs / 1000;
    return this.cues.find((cue, beat) => !this.judgments[beat] && time <= cue.time + endWindow);
  }

  stitchQuality(stitch: number): StitchQuality {
    const tap = this.judgments[stitch * 2]?.grade;
    const pull = this.judgments[stitch * 2 + 1]?.grade;
    if (!pull) return 'empty';
    if (tap === 'perfect' && pull === 'perfect') return 'perfect';
    if (tap && tap !== 'miss' && pull !== 'miss') return 'good';
    return tap && tap !== 'miss' ? 'loose' : 'empty';
  }

  private set(judgment: Judgment) {
    this.judgments[judgment.beat] = judgment;
    // Commit in chart order even if a delayed pointer event arrives out of order.
    while (this.judgments[this.nextCommit]) {
      const { grade } = this.judgments[this.nextCommit]!;
      const score = this.score;
      this.nextCommit++;
      score[grade]++;
      score.combo = grade === 'miss' ? 0 : score.combo + 1;
      score.maxCombo = Math.max(score.maxCombo, score.combo);
      const weight = score.perfect + score.good * rhythm.goodWeight;
      score.accuracy = weight / this.nextCommit;
      score.points = Math.round(weight / this.cues.length * rhythm.maxScore);
    }
    return judgment;
  }
}
