import { beatSeconds, countInSeconds, rhythm, totalSeconds } from './pattern';

const SAMPLE_RATE = 44_100;
export const musicTail = 0.85;

const chords = [
  { bass: 42, pad: [54, 57, 61, 64, 68], melody: [73, 76, 80, 76] },
  { bass: 38, pad: [50, 57, 61, 66, 69], melody: [73, 78, 76, 69] },
  { bass: 45, pad: [52, 57, 59, 61, 64], melody: [71, 73, 76, 81] },
  { bass: 40, pad: [52, 56, 59, 61, 66], melody: [80, 76, 71, 68] },
] as const;

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function noise(context: BaseAudioContext, duration: number, channels: number, decay: number) {
  const buffer = context.createBuffer(channels, Math.round(context.sampleRate * duration), context.sampleRate);
  let seed = 930781;
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let sample = 0; sample < data.length; sample++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[sample] = (seed / 0x80000000 - 1) * (1 - sample / data.length) ** decay;
    }
  }
  return buffer;
}

function envelope(gain: AudioParam, time: number, level: number, attack: number, length: number) {
  gain.setValueAtTime(0.0001, time);
  gain.exponentialRampToValueAtTime(level, time + attack);
  gain.exponentialRampToValueAtTime(0.0001, time + length);
}

interface Voice {
  time: number;
  midi: number;
  duration: number;
  level: number;
  type?: OscillatorType;
  attack?: number;
  detune?: number;
}

function tone(target: AudioNode, options: Voice) {
  const { time, midi, duration, level, type = 'sine', attack = 0.015, detune = 0 } = options;
  const context = target.context;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = hertz(midi);
  oscillator.detune.value = detune;
  envelope(volume.gain, time, level, attack, duration);
  oscillator.connect(volume).connect(target);
  oscillator.start(time);
  oscillator.stop(time + duration + 0.01);
}

function kick(target: AudioNode, time: number, level: number) {
  const context = target.context;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.frequency.setValueAtTime(138, time);
  oscillator.frequency.exponentialRampToValueAtTime(44, time + 0.10);
  envelope(volume.gain, time, level, 0.007, 0.33);
  oscillator.connect(volume).connect(target);
  oscillator.start(time);
  oscillator.stop(time + 0.34);
}

function brush(target: AudioNode, buffer: AudioBuffer, time: number, frequency: number, level: number, length: number) {
  const context = target.context;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 0.8;
  envelope(gain.gain, time, level, 0.004, length);
  source.connect(filter).connect(gain).connect(target);
  source.start(time);
  source.stop(time + length + 0.01);
}

export async function renderMusic() {
  const context = new OfflineAudioContext(2, Math.ceil((totalSeconds + musicTail) * SAMPLE_RATE), SAMPLE_RATE);
  const mix = context.createGain();
  mix.gain.value = 0.83;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 16;
  compressor.ratio.value = 2.5;
  mix.connect(compressor).connect(context.destination);

  const phrasing = context.createGain();
  phrasing.gain.setValueAtTime(1, 0);
  phrasing.gain.setValueAtTime(1, totalSeconds - 1.15);
  phrasing.gain.exponentialRampToValueAtTime(0.001, totalSeconds + musicTail - 0.01);
  phrasing.connect(mix);

  const space = context.createGain();
  const reverb = context.createConvolver();
  const wet = context.createGain();
  reverb.buffer = noise(context, 1.85, 2, 3.7);
  wet.gain.value = 0.22;
  space.connect(phrasing);
  space.connect(reverb).connect(wet).connect(phrasing);

  const echo = context.createDelay();
  const feedback = context.createGain();
  echo.delayTime.value = 0.75 * beatSeconds;
  feedback.gain.value = 0.23;
  echo.connect(feedback).connect(echo);
  echo.connect(wet);

  const percussion = noise(context, 0.45, 1, 1.5);
  const pad = context.createBiquadFilter();
  pad.type = 'lowpass';
  pad.frequency.value = 1320;
  pad.Q.value = 0.3;
  pad.connect(space);

  for (let beat = 0; beat < rhythm.countIn; beat++) {
    const time = beat * beatSeconds;
    tone(space, { time, midi: beat === 0 ? 81 : 76, duration: 0.19, level: 0.16, type: 'triangle' });
    tone(space, { time, midi: 61, duration: 0.42, level: 0.055, attack: 0.032 });
  }

  for (let bar = 0; bar < rhythm.bars; bar++) {
    const time = countInSeconds + bar * rhythm.beatsPerBar * beatSeconds;
    const section = Math.floor(bar / 4);
    const chord = chords[bar % chords.length];
    const lastBar = bar === rhythm.bars - 1;
    const pan = context.createStereoPanner();
    pan.pan.value = bar % 2 === 0 ? -0.19 : 0.19;
    pan.connect(space);
    const delaySend = context.createGain();
    delaySend.gain.value = 0.39;
    pan.connect(delaySend).connect(echo);

    for (const [voice, note] of chord.pad.entries()) {
      const duration = lastBar ? 2.22 : 3.02;
      tone(pad, { time, midi: note, duration, level: 0.038, attack: 0.32, detune: voice % 2 ? -5 : 5 });
      if (section > 0) {
        tone(pad, { time, midi: note + (voice > 2 ? 12 : 0), duration, level: 0.016,
          attack: 0.41, type: 'triangle', detune: voice % 2 ? 7 : -7 });
      }
    }

    for (const beat of [0, 1, 2, 3]) {
      const hit = time + beat * beatSeconds;
      const downbeat = beat % 2 === 0;
      if (downbeat || section > 0) kick(phrasing, hit, downbeat ? 0.26 : 0.092);
      if (downbeat || section > 1) {
        tone(phrasing, { time: hit, midi: chord.bass + (downbeat ? 0 : 12),
          duration: downbeat ? 0.7 : 0.28, level: downbeat ? 0.148 : 0.045, attack: 0.034 });
      }
      if (!downbeat) {
        brush(space, percussion, hit, 1780, section ? 0.16 : 0.10, 0.16);
        tone(space, { time: hit, midi: 57, duration: 0.115, level: 0.054, type: 'triangle' });
      }
      if (section > 0) brush(space, percussion, hit + beatSeconds / 2, 6500, 0.085, 0.092);
      if (section > 1 && beat === 3 && !lastBar) {
        brush(space, percussion, hit + beatSeconds * 0.75, 3900, 0.10, 0.12);
      }
    }

    const motif = [0.5, 1.75, 2.5, 3.25];
    for (const [i, subdivision] of motif.entries()) {
      if (section === 0 && i % 2 || lastBar && i > 1) continue;
      const start = time + subdivision * beatSeconds;
      const note = chord.melody[(i + (section === 2 ? 1 : 0)) % motif.length];
      tone(pan, { time: start, midi: note, duration: 0.68, level: section > 0 ? 0.104 : 0.068 });
      tone(pan, { time: start, midi: note + 12, duration: 0.31, level: 0.026, type: 'triangle' });
    }
    if (section >= 2 && !lastBar) {
      tone(space, { time: time + 1.5 * beatSeconds, midi: chord.pad[3] + 12,
        duration: 1.24, level: 0.052, attack: 0.18 });
    }
  }
  return context.startRendering();
}

export function makeEffects(mix: AudioNode) {
  const rustle = noise(mix.context, 0.28, 1, 2);
  return (kind: 'tap' | 'swipe', perfect: boolean) => {
    const time = mix.context.currentTime + 0.006;
    if (kind === 'tap') {
      brush(mix, rustle, time, 2350, 0.115, 0.062);
      tone(mix, { time, midi: perfect ? 91 : 84, duration: 0.12, level: 0.081, attack: 0.005 });
    } else {
      brush(mix, rustle, time, 4200, 0.18, 0.21);
      tone(mix, { time: time + 0.04, midi: perfect ? 88 : 81, duration: 0.25, level: 0.077, attack: 0.031 });
    }
  };
}
