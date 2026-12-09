import { describe, expect, it } from 'vitest';
import { clockAt } from '../src/audio';
import { swipeDirection } from '../src/input';
import { Judge, timingGrade } from '../src/judge';
import { beatSeconds, chart, countInSeconds, rhythm, songSeconds, whale } from '../src/pattern';

describe('chart and judgment', () => {
  it('fits 32 stitches into 16 bars after a four-beat count-in', () => {
    expect(whale).toHaveLength(32);
    expect(chart).toHaveLength(64);
    expect(whale).toHaveLength(rhythm.bars * rhythm.beatsPerBar / 2);
    expect(countInSeconds).toBeCloseTo(2.30769);
    expect(songSeconds).toBeCloseTo(36.92308);
    expect(chart.at(-1)?.time).toBeCloseTo(songSeconds - beatSeconds);
  });

  it.each([
    [-120.001, 'miss'], [-120, 'good'], [-50.001, 'good'], [-50, 'perfect'],
    [0, 'perfect'], [50, 'perfect'], [50.001, 'good'], [120, 'good'], [120.001, 'miss'],
  ])('judges an error of %s ms as %s', (delta, grade) => {
    expect(timingGrade(Number(delta))).toBe(grade);
  });

  it('judges a tap and a correctly directed swipe using their own timestamps', () => {
    const judge = new Judge(chart);
    expect(judge.input(0, { kind: 'tap' })?.grade).toBe('perfect');
    expect(judge.input(beatSeconds + 0.12, { kind: 'swipe', direction: 'right' })?.grade).toBe('good');
    expect(judge.stitchQuality(0)).toBe('good');
    expect(judge.score.maxCombo).toBe(2);
    expect(judge.score.accuracy).toBe(0.85);
  });

  it('marks wrong types and directions as a miss and preserves loose thread', () => {
    const judge = new Judge(chart);
    expect(judge.input(0, { kind: 'tap' })?.grade).toBe('perfect');
    expect(judge.input(beatSeconds, { kind: 'swipe', direction: 'left' })?.grade).toBe('miss');
    expect(judge.stitchQuality(0)).toBe('loose');
    expect(judge.input(2 * beatSeconds, { kind: 'swipe', direction: 'right' })?.grade).toBe('miss');
    expect(judge.input(3 * beatSeconds, { kind: 'tap' })?.grade).toBe('miss');
    expect(judge.stitchQuality(1)).toBe('empty');
    expect(judge.score.combo).toBe(0);
  });

  it('ignores count-in input and locks one judgment per beat including early input', () => {
    const judge = new Judge(chart);
    expect(judge.input(-beatSeconds, { kind: 'tap' })).toBeUndefined();
    expect(judge.input(0, { kind: 'tap' })?.grade).toBe('perfect');
    expect(judge.input(0.01, { kind: 'tap' })).toBeUndefined();
    expect(judge.input(beatSeconds - 0.21, { kind: 'swipe', direction: 'right' })?.grade).toBe('miss');
    expect(judge.input(beatSeconds, { kind: 'swipe', direction: 'right' })).toBeUndefined();
    expect(judge.score.perfect).toBe(1);
    expect(judge.score.points).toBe(1563);
  });

  it('commits chart order after a frame hitch and grades delayed input by its timestamp', () => {
    const judge = new Judge(chart);
    judge.input(beatSeconds + 0.015, { kind: 'swipe', direction: 'right' });
    expect(judge.score.combo).toBe(0);
    judge.input(0.045, { kind: 'tap' });
    judge.advance(3.1 * beatSeconds);
    expect(judge.score.perfect).toBe(2);
    expect(judge.score.maxCombo).toBe(2);
    expect(judge.score.miss).toBe(1);
    judge.advance(songSeconds);
    expect(judge.score.miss).toBe(62);
    expect(judge.score.points).toBe(3125);
  });

  it('holds expiration briefly for event dispatch without expanding the scoring window', () => {
    const judge = new Judge(chart);
    expect(judge.advance(0.180)).toHaveLength(0);
    expect(judge.input(0.120, { kind: 'tap' })?.grade).toBe('good');
    expect(judge.advance(beatSeconds + 0.211)[0]?.grade).toBe('miss');
  });

  it('awards exactly 100,000 points for a full perfect run', () => {
    const judge = new Judge(chart);
    for (const cue of chart) {
      judge.input(cue.time, cue.kind === 'tap' ? { kind: 'tap' } : { kind: 'swipe', direction: cue.direction });
    }
    expect(judge.score).toEqual({
      accuracy: 1, combo: 64, maxCombo: 64, points: 100_000, perfect: 64, good: 0, miss: 0,
    });
  });
});

describe('pointer direction', () => {
  it.each([
    [32, 0, 'right'], [-36, 4, 'left'], [3, 42, 'down'], [0, -32, 'up'], [32, 32, undefined],
    [31.99, 0, undefined], [20, 22, undefined], [0, 0, undefined],
  ] as const)('classifies movement (%s, %s) as %s', (x, y, direction) => {
    expect(swipeDirection(x, y)).toBe(direction);
  });

  it('includes the cone boundary and rejects a broader diagonal', () => {
    const angle = rhythm.swipeConeDeg * Math.PI / 180;
    expect(swipeDirection(Math.cos(angle - 0.001) * 40, Math.sin(angle - 0.001) * 40)).toBe('right');
    expect(swipeDirection(Math.cos(angle + 0.001) * 40, Math.sin(angle + 0.001) * 40)).toBeUndefined();
  });
});

it('maps the original event time instead of the time its handler executes', () => {
  expect(clockAt(1240, 2.5, 1300)).toBeCloseTo(2.44);
  expect(clockAt(performance.timeOrigin + 1240, 2.5, 1300)).toBeCloseTo(2.44);
});
