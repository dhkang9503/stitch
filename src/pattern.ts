export type Direction = 'up' | 'right' | 'down' | 'left';
export type Point = readonly [number, number];
export type Thread = 'silver' | 'violet' | 'gold';

export interface Stitch {
  from: Point;
  to: Point;
  bend: number;
  thread: Thread;
  direction: Direction;
}

export const directions = {
  up: { arrow: '↑', vector: [0, -1] },
  right: { arrow: '→', vector: [1, 0] },
  down: { arrow: '↓', vector: [0, 1] },
  left: { arrow: '←', vector: [-1, 0] },
} as const;

export function directionOf(x: number, y: number): Direction {
  if (Math.abs(x) >= Math.abs(y)) return x >= 0 ? 'right' : 'left';
  return y >= 0 ? 'down' : 'up';
}

function line(from: Point, to: Point, bend: number, thread: Thread): Stitch {
  return { from, to, bend, thread, direction: directionOf(to[0] - from[0], to[1] - from[1]) };
}

function path(points: readonly Point[], bends: readonly number[], thread: Thread): Stitch[] {
  return bends.map((bend, i) => line(points[i], points[i + 1], bend, thread));
}

export const whale = [
  ...path(
    [[257, 94], [303, 82], [348, 81], [389, 93], [420, 112], [433, 137],
      [416, 161], [380, 180], [335, 192], [280, 196], [227, 184], [180, 166],
      [132, 133], [96, 137], [55, 156], [44, 121], [66, 79], [93, 103],
      [142, 117], [197, 111], [257, 94]],
    [-3, -3, -3, -2, -4, -6, -4, -3, -3, -3, -3, -1, 5, -6, 5, -7, 3, 5, 5, 2],
    'silver',
  ),
  ...path(
    [[286, 187], [266, 221], [225, 251], [188, 263], [217, 226], [247, 190]],
    [-3, -5, -4, -4, 6], 'violet',
  ),
  ...path(
    [[306, 175], [345, 170], [376, 157], [403, 143], [419, 121]],
    [3, 2, 3, 2], 'violet',
  ),
  line([382, 118], [390, 119], 4, 'gold'),
  line([316, 46], [339, 46], 0, 'gold'),
  line([327.5, 34], [327.5, 58], 0, 'gold'),
] satisfies readonly Stitch[];

export const rhythm = {
  bpm: 104,
  beatsPerBar: 4,
  bars: 16,
  countIn: 4,
  perfectMs: 50,
  goodMs: 120,
  dispatchGraceMs: 90,
  swipeMinPx: 32,
  swipeConeDeg: 38,
  goodWeight: 0.7,
  maxScore: 100_000,
  offsetLimitMs: 160,
} as const;

export const beatSeconds = 60 / rhythm.bpm;
export const songBeats = rhythm.beatsPerBar * rhythm.bars;
export const countInSeconds = rhythm.countIn * beatSeconds;
export const songSeconds = songBeats * beatSeconds;
export const totalSeconds = countInSeconds + songSeconds;

export type Cue =
  | { kind: 'tap'; time: number; stitch: number }
  | { kind: 'swipe'; time: number; stitch: number; direction: Direction };

export const chart: readonly Cue[] = whale.flatMap((stitch, i) => [
  { kind: 'tap', time: i * 2 * beatSeconds, stitch: i },
  { kind: 'swipe', time: (i * 2 + 1) * beatSeconds, stitch: i, direction: stitch.direction },
]);
