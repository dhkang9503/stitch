import { makeEffects, renderMusic } from './music';
import { totalSeconds } from './pattern';

export function clockAt(performanceMs: number, audioSeconds: number, anchorMs: number) {
  const normalized = performanceMs > 1e12 ? performanceMs - performance.timeOrigin : performanceMs;
  return audioSeconds + (normalized - anchorMs) / 1000;
}

export class AudioEngine {
  private context?: AudioContext;
  private master?: GainNode;
  private effect?: ReturnType<typeof makeEffects>;
  private music?: Promise<AudioBuffer>;
  private source?: AudioBufferSourceNode;
  private startedAt = 0;
  private cursor = 0;
  private lastAudible = 0;
  private muted = false;

  constructor(private interrupted: () => void) {}

  get running() { return Boolean(this.source); }

  async start(offset: number) {
    this.stopSource();
    const context = this.context ?? this.createContext();
    // Browser user activation reaches resume before asynchronous rendering begins.
    await context.resume();
    const buffer = await (this.music ??= renderMusic().catch(error => {
      this.music = undefined;
      throw error;
    }));
    if (context.state !== 'running') throw new Error('Audio context is suspended');
    this.cursor = offset;
    this.lastAudible = offset;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master!);
    this.startedAt = context.currentTime + 0.08;
    source.start(this.startedAt, offset);
    this.source = source;
    source.onended = () => {
      source.disconnect();
      if (this.source !== source) return;
      this.source = undefined;
      this.cursor = totalSeconds;
    };
  }

  time(performanceMs = performance.now()) {
    if (!this.source || this.context?.state !== 'running') return this.cursor;
    return this.cursor + this.outputTime(performanceMs) - this.startedAt;
  }

  sample() {
    const position = this.time();
    this.lastAudible = Math.max(this.cursor, position);
    return position;
  }

  pause() {
    const context = this.context;
    let measured = this.lastAudible;
    if (this.source && context) {
      if (context.state === 'running') measured = this.time();
      else {
        const stoppedAt = context.getOutputTimestamp?.().contextTime || context.currentTime - this.latency(context);
        measured = this.cursor + stoppedAt - this.startedAt;
      }
    }
    this.cursor = Math.min(totalSeconds, Math.max(0, this.cursor, this.lastAudible, measured));
    this.stopSource();
    return this.cursor;
  }

  reset() {
    this.stopSource();
    this.cursor = 0;
    this.lastAudible = 0;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.84, this.context.currentTime, 0.015);
    }
  }

  playEffect(kind: 'tap' | 'swipe', perfect: boolean) {
    if (this.context?.state === 'running') this.effect?.(kind, perfect);
  }

  private createContext() {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.84;
    this.master.connect(context.destination);
    this.effect = makeEffects(this.master);
    context.addEventListener('statechange', () => {
      if (this.source && context.state !== 'running') this.interrupted();
    });
    return context;
  }

  private outputTime(performanceMs: number) {
    const context = this.context!;
    const stamp = context.getOutputTimestamp?.();
    const now = performance.now();
    if (stamp?.contextTime && stamp.performanceTime != null &&
        Math.abs(stamp.performanceTime - now) < 500) {
      return clockAt(performanceMs, stamp.contextTime, stamp.performanceTime);
    }
    return clockAt(performanceMs, context.currentTime - this.latency(context), now);
  }

  private latency(context: AudioContext) {
    return (context.baseLatency || 0) + (context.outputLatency || 0);
  }

  private stopSource() {
    if (!this.source) return;
    const source = this.source;
    this.source = undefined;
    source.stop();
    source.disconnect();
  }
}
