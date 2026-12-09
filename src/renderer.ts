import { directions, type Cue, type Point, type Stitch, type Thread } from './pattern';
import type { Judge, Judgment, StitchQuality } from './judge';

const width = 480;
const height = 330;
const violet = '#c3b3ff';
const gold = '#e1b893';
const clamp = (number: number, min = 0, max = 1) => Math.max(min, Math.min(max, number));
const ease = (progress: number) => 1 - (1 - progress) ** 3;

const threads: Record<Thread, readonly [string, string, string]> = {
  silver: ['#5b4a96', '#ae9eef', '#f1e9ff'],
  violet: ['#534075', '#9e81d5', '#d9c2ff'],
  gold: ['#8d5b54', '#dfaa84', '#ffe1af'],
};

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function star(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(x, y - radius);
  context.quadraticCurveTo(x + radius * 0.18, y - radius * 0.22, x + radius * 0.76, y);
  context.quadraticCurveTo(x + radius * 0.17, y + radius * 0.16, x, y + radius);
  context.quadraticCurveTo(x - radius * 0.17, y + radius * 0.17, x - radius * 0.76, y);
  context.quadraticCurveTo(x - radius * 0.19, y - radius * 0.20, x, y - radius);
  context.fill();
}

function background(context: CanvasRenderingContext2D, cover: boolean) {
  context.fillStyle = '#151223';
  context.fillRect(0, 0, width, height);
  const light = context.createRadialGradient(236, 137, 11, 236, 147, 268);
  light.addColorStop(0, cover ? '#312448' : '#251e39');
  light.addColorStop(0.61, '#20192f');
  light.addColorStop(1, '#13101e');
  context.fillStyle = light;
  context.fillRect(0, 0, width, height);

  const weave = document.createElement('canvas');
  weave.width = weave.height = 96;
  const fabric = weave.getContext('2d')!;
  const random = randomSequence(2831);
  for (let y = 0; y < 96; y += 2) {
    for (let x = 0; x < 96; x += 2) {
      const pale = (x / 2 + y / 2) % 2 === 0;
      fabric.fillStyle = pale ? `rgba(193,167,225,${0.022 + random() * 0.10})`
        : `rgba(5,3,13,${0.17 + random() * 0.30})`;
      fabric.fillRect(x, y, pale ? 1.8 : 2, pale ? 0.8 : 1.15);
    }
  }
  context.fillStyle = context.createPattern(weave, 'repeat')!;
  context.fillRect(0, 0, width, height);

  context.lineWidth = 0.8;
  context.strokeStyle = '#c5abc02c';
  for (const [x, y, dx, dy] of [[20, 20, 1, 1], [460, 20, -1, 1], [20, 310, 1, -1], [460, 310, -1, -1]]) {
    context.beginPath();
    context.moveTo(x, y + dy * 12);
    context.lineTo(x, y);
    context.lineTo(x + dx * 12, y);
    context.stroke();
    context.fillStyle = '#c5abc057';
    context.fillRect(x + 3 * dx - 0.7, y + 3 * dy - 0.7, 1.4, 1.4);
  }
  for (let i = 0; i < (cover ? 89 : 44); i++) {
    const x = 24 + random() * 432;
    const y = 23 + random() * 283;
    const alpha = 0.06 + random() * (cover ? 0.36 : 0.19);
    if (i % 11 === 0) {
      star(context, x, y, random() * 2.3 + 1.6, `rgba(219,196,251,${alpha})`);
      continue;
    }
    context.fillStyle = `rgba(222,194,238,${alpha})`;
    context.beginPath();
    context.arc(x, y, random() * 0.8 + 0.35, 0, Math.PI * 2);
    context.fill();
  }
}

function needle(context: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  const chrome = context.createLinearGradient(0, -4, 0, 4);
  chrome.addColorStop(0, '#52446c');
  chrome.addColorStop(0.23, '#dad2ef');
  chrome.addColorStop(0.45, '#f8e6dc');
  chrome.addColorStop(0.66, '#a696c8');
  chrome.addColorStop(1, '#302643');

  context.shadowColor = '#050310';
  context.shadowBlur = 7;
  context.shadowOffsetY = 3;
  context.fillStyle = chrome;
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(19, -3, 34, -3);
  context.lineTo(length - 5, -3.5);
  context.quadraticCurveTo(length + 3, -3, length, 0.5);
  context.quadraticCurveTo(length - 1, 4, length - 7, 3.7);
  context.lineTo(35, 2.65);
  context.quadraticCurveTo(15, 2.3, 0, 0);
  context.closePath();
  context.ellipse(length - 7, 0.05, 4.6, 1.45, 0, 0, 2 * Math.PI);
  context.fill('evenodd');
  context.shadowBlur = context.shadowOffsetY = 0;
  context.strokeStyle = '#fdf1ff98';
  context.lineWidth = 0.65;
  context.beginPath();
  context.moveTo(19, -0.55);
  context.lineTo(length - 15, -1.2);
  context.stroke();
  context.restore();
}

function coverArt(context: CanvasRenderingContext2D) {
  const ambient = context.createRadialGradient(248, 160, 0, 248, 160, 165);
  ambient.addColorStop(0, '#b065cf30');
  ambient.addColorStop(1, '#9a62ff00');
  context.fillStyle = ambient;
  context.fillRect(0, 0, width, height);

  const threads = [
    { width: 9, style: '#9c74f322', blur: 19 },
    { width: 3.2, style: '#10081d99', blur: 1 },
    { width: 1.75, style: '#a995e9', blur: 6 },
    { width: 0.65, style: '#edcffccf', blur: 0 },
  ];
  for (const pass of threads) {
    context.save();
    context.strokeStyle = pass.style;
    context.lineWidth = pass.width;
    context.shadowColor = '#a97eff';
    context.shadowBlur = pass.blur;
    context.beginPath();
    context.moveTo(107, 239);
    context.bezierCurveTo(172, 274, 355, 212, 355, 133);
    context.bezierCurveTo(355, 75, 183, 76, 163, 147);
    context.bezierCurveTo(145, 217, 250, 220, 304, 159);
    context.bezierCurveTo(327, 133, 301, 122, 275, 138);
    context.stroke();
    context.restore();
  }

  needle(context, 186, 217, -0.727, 146);
  context.save();
  context.shadowColor = '#bd9fff';
  context.shadowBlur = 12;
  star(context, 186, 217, 10, '#f7dbff');
  star(context, 330, 194, 7, '#dfb38e');
  star(context, 140, 111, 5.4, '#d0adec');
  star(context, 348, 91, 4.5, '#cfadeb');
  star(context, 250, 74, 3.8, '#d9b89a');
  context.restore();
}

function hole(context: CanvasRenderingContext2D, [x, y]: Point, alpha = 1) {
  context.save();
  context.globalAlpha *= alpha;
  context.fillStyle = '#0e091a';
  context.beginPath();
  context.ellipse(x, y, 2.65, 1.85, -0.3, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#c5afd65b';
  context.lineWidth = 0.75;
  context.stroke();
  context.restore();
}

function embroidery(context: CanvasRenderingContext2D, stitch: Stitch, quality: StitchQuality, slack = 0) {
  const { from: [x, y], to: [ex, ey] } = stitch;
  const dx = ex - x;
  const dy = ey - y;
  const length = Math.hypot(dx, dy);
  const sx = -dy / length;
  const sy = dx / length;
  const bend = stitch.bend + slack + (quality === 'loose' ? 15 : 0);
  const mx = (x + ex) / 2 + sx * bend;
  const my = (y + ey) / 2 + sy * bend;
  hole(context, stitch.from, quality === 'empty' ? 0.56 : 0.9);
  hole(context, stitch.to, quality === 'empty' ? 0.56 : 0.9);
  context.save();
  context.lineCap = 'round';
  if (quality === 'empty') {
    context.globalAlpha = 0.5;
    context.strokeStyle = '#aa95cd';
    context.lineWidth = 0.8;
    context.setLineDash([1, 4.7]);
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(mx, my, ex, ey);
    context.stroke();
    context.restore();
    return;
  }
  if (quality === 'loose') context.globalAlpha = 0.47;
  if (quality === 'good') context.globalAlpha = 0.86;

  const [dark, middle, light] = threads[stitch.thread];
  const passes = [
    { color: '#0b0714', width: 4.7, shift: 1, shadow: 2 },
    { color: dark, width: 3.55, shift: 0.35, shadow: quality === 'perfect' ? 7 : 1 },
    { color: middle, width: 2.35, shift: 0, shadow: 0 },
    { color: light, width: 0.66, shift: -0.67, shadow: 0 },
  ];
  for (const { color, width, shift, shadow } of passes) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.shadowColor = color;
    context.shadowBlur = shadow;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(mx + sx * shift, my + sy * shift, ex, ey);
    context.stroke();
  }
  // Short, alternating highlights read as twisted fibers at larger display sizes.
  context.strokeStyle = light;
  context.globalAlpha *= 0.6;
  context.lineWidth = 0.65;
  context.beginPath();
  for (let distance = 4; distance < length - 2; distance += 3.7) {
    const t = distance / length;
    const px = (1 - t) ** 2 * x + 2 * (1 - t) * t * mx + t ** 2 * ex;
    const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * my + t ** 2 * ey;
    context.moveTo(px - sx * 0.95 - dx / length, py - sy * 0.95 - dy / length);
    context.lineTo(px + sx * 0.75, py + sy * 0.75);
  }
  context.stroke();
  context.restore();
}

interface Effect {
  at: number;
  event: Judgment;
}

export class StitchRenderer {
  private context: CanvasRenderingContext2D;
  private fabric = document.createElement('canvas');
  private artwork = document.createElement('canvas');
  private artworkKey = '';
  private isCover?: boolean;
  private effect?: Effect;
  private dragX = 0;
  private dragY = 0;
  private ratioX = 1;
  private ratioY = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private canvas: HTMLCanvasElement, private pattern: readonly Stitch[]) {
    this.context = canvas.getContext('2d', { alpha: false })!;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(rect.width * dpr);
    const pixelHeight = Math.round(rect.height * dpr);
    if (this.canvas.width === pixelWidth && this.canvas.height === pixelHeight) return;
    for (const layer of [this.canvas, this.fabric, this.artwork]) {
      layer.width = pixelWidth;
      layer.height = pixelHeight;
    }
    this.ratioX = pixelWidth / width;
    this.ratioY = pixelHeight / height;
    this.isCover = undefined;
    this.artworkKey = '';
  }

  drag(x: number, y: number) {
    this.dragX = clamp(x * 0.85, -85, 85);
    this.dragY = clamp(y * 0.85, -85, 85);
  }

  feedback(event: Judgment, now: number) {
    this.effect = { at: now, event };
  }

  reset() {
    this.effect = undefined;
    this.drag(0, 0);
  }

  cover() {
    this.drawFabric(true);
    this.context.drawImage(this.fabric, 0, 0);
  }

  play(judge: Judge, cue: Cue | undefined, time: number, now: number, finished = false) {
    this.drawFabric(false);
    const context = this.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(this.fabric, 0, 0);

    const effect = finished ? undefined : this.effect;
    const age = effect ? now - effect.at : Infinity;
    const animated = effect && effect.event.grade !== 'miss' && effect.event.beat % 2 === 1 && age < 360
      ? Math.floor(effect.event.beat / 2) : -1;
    const qualities = this.pattern.map((_, index) => {
      return (finished || judge.judgments[index * 2 + 1]) && index !== animated ? judge.stitchQuality(index) : '-';
    });
    const key = qualities.join();
    if (key !== this.artworkKey) {
      const art = this.artwork.getContext('2d')!;
      art.setTransform(1, 0, 0, 1, 0, 0);
      art.clearRect(0, 0, this.artwork.width, this.artwork.height);
      art.setTransform(this.ratioX, 0, 0, this.ratioY, 0, 0);
      for (const [index, quality] of qualities.entries()) {
        if (quality !== '-') embroidery(art, this.pattern[index], quality);
      }
      this.artworkKey = key;
    }
    context.drawImage(this.artwork, 0, 0);
    context.setTransform(this.ratioX, 0, 0, this.ratioY, 0, 0);
    if (animated >= 0) {
      const slack = this.reduced.matches ? 0 : 24 * (1 - ease(clamp(age / 360)));
      embroidery(context, this.pattern[animated], judge.stitchQuality(animated), slack);
    }
    if (cue) this.guide(cue, cue.time - time, judge);
    if (effect && effect.event.grade !== 'miss' && age < 540) this.spark(effect.event, age);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawFabric(cover: boolean) {
    if (cover === this.isCover) return;
    const context = this.fabric.getContext('2d')!;
    context.setTransform(this.ratioX, 0, 0, this.ratioY, 0, 0);
    background(context, cover);
    if (cover) coverArt(context);
    this.isCover = cover;
  }

  private guide(cue: Cue, until: number, judge: Judge) {
    const context = this.context;
    const stitch = this.pattern[cue.stitch];
    const [x, y] = stitch.from;
    const pulse = Math.exp(-Math.abs(until) * 12);
    const moving = !this.reduced.matches;
    const color = cue.kind === 'swipe' ? gold : violet;
    const aura = context.createRadialGradient(x, y, 0, x, y, 41 + pulse * 11);
    aura.addColorStop(0, cue.kind === 'swipe' ? '#e4a1773b' : '#a483f94d');
    aura.addColorStop(1, '#1c142400');
    context.fillStyle = aura;
    context.fillRect(x - 55, y - 55, 110, 110);
    context.save();
    context.strokeStyle = color;
    context.globalAlpha = 0.35 + pulse * 0.65;
    context.lineWidth = 1.12;
    context.beginPath();
    context.arc(x, y, 8 + (moving ? (1 - pulse) * 10 : 0), 0, 2 * Math.PI);
    context.stroke();
    context.restore();
    if (cue.kind === 'tap') {
      const lift = moving ? (1 - pulse) * 12 : 0;
      needle(context, x + lift * 0.55, y - lift, -1.08, 58);
      star(context, x, y, 3 + pulse * 3, violet);
      return;
    }

    const tapped = judge.judgments[cue.stitch * 2]?.grade;
    const [dx, dy] = directions[cue.direction].vector;
    if (tapped && tapped !== 'miss') {
      const threadX = x + dx * 25 + this.dragX;
      const threadY = y + dy * 25 + this.dragY;
      const droop = 38 - Math.min(28, Math.hypot(this.dragX, this.dragY) / 2);
      hole(context, stitch.from);
      context.save();
      context.strokeStyle = '#c2a5f1';
      context.shadowColor = violet;
      context.shadowBlur = 6;
      context.lineWidth = 1.7;
      context.beginPath();
      context.moveTo(x, y);
      context.bezierCurveTo(x - dx * 20, y + droop, threadX - dx * 17, threadY + droop, threadX, threadY);
      context.stroke();
      context.restore();
    }

    const reach = 38 + (moving ? pulse * 5 : 0);
    const ax = x + dx * reach;
    const ay = y + dy * reach;
    context.strokeStyle = gold;
    context.lineWidth = 1.6;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(ax - dx * 15, ay - dy * 15);
    context.lineTo(ax, ay);
    context.moveTo(ax - dx * 8 - dy * 5, ay - dy * 8 + dx * 5);
    context.lineTo(ax, ay);
    context.lineTo(ax - dx * 8 + dy * 5, ay - dy * 8 - dx * 5);
    context.stroke();
  }

  private spark(event: Judgment, age: number) {
    const context = this.context;
    const stitch = this.pattern[Math.floor(event.beat / 2)];
    const [x, y] = event.beat % 2 === 0 ? stitch.from : stitch.to;
    const progress = clamp(age / 540);
    const sparks = event.grade === 'perfect' ? 6 : 2;
    const color = event.beat % 2 === 0 ? violet : gold;
    context.save();
    context.globalAlpha = (1 - progress) ** 2;
    star(context, x, y, 10 - progress * 4, color);
    if (!this.reduced.matches) {
      context.strokeStyle = color;
      context.lineWidth = 1;
      context.beginPath();
      context.arc(x, y, 7 + progress * 43, 0, 2 * Math.PI);
      context.stroke();
      for (let i = 0; i < sparks; i++) {
        const angle = i * 2.39;
        const distance = 8 + progress * (16 + i * 5);
        star(context, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2.3, color);
      }
    }
    context.restore();
  }
}
