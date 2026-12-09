import './style.css';
import { AudioEngine } from './audio';
import { PointerInput, swipeDirection } from './input';
import { Judge, type Gesture, type Judgment } from './judge';
import {
  beatSeconds, chart, countInSeconds, directions, rhythm, songSeconds, totalSeconds, whale,
  type Cue, type Direction,
} from './pattern';
import { StitchRenderer } from './renderer';
import { loadRecord, loadSettings, saveRecord, saveSettings } from './storage';

document.querySelector('#app')!.innerHTML = `
<div class="shell" data-screen="home">
  <header class="masthead">
    <div class="studio"><span class="studio-mark" aria-hidden="true">✦</span><span>DraftLabs <b>Studio</b></span></div>
    <button class="mild header-settings" id="settings-button" type="button"><span class="settings-icon" aria-hidden="true">⚙︎</span> Settings</button>
    <button class="mild header-pause" id="pause-button" type="button"><span class="pause-icon" aria-hidden="true"></span> Pause</button>
  </header>

  <main class="game">
    <div class="home-heading">
      <p class="eyebrow with-rules">Rhythm embroidery</p>
      <h1 class="wordmark">STITCH</h1>
      <p class="tagline">Stitch on the beat to reveal the pattern.</p>
    </div>

    <div class="play-heading">
      <div class="track-meta"><div><p class="eyebrow">Now stitching</p><h1>Afterlight</h1></div>
        <span class="counter"><strong id="stitched">00</strong> / ${whale.length}</span></div>
      <div class="progress-meta">
        <progress id="progress" max="1" value="0" aria-label="Song progress"></progress>
        <span id="time">0:00 / 0:37</span>
      </div>
    </div>

    <div class="result-heading">
      <p class="eyebrow with-rules">Afterlight</p>
      <h1>Celestial Whale</h1>
      <p class="tagline" id="result-caption">Your finished embroidery</p>
    </div>

    <div class="fabric-frame">
      <canvas id="fabric" width="480" height="330" role="img" aria-label="A silver needle on woven midnight cloth"></canvas>
    </div>

    <div class="home-actions">
      <button type="button" class="primary" id="play"><span class="play-icon" aria-hidden="true"></span> Play</button>
      <div class="best"><span><i aria-hidden="true">✧</i> Best score</span><strong id="best">—</strong></div>
    </div>

    <div class="play-actions">
      <div class="cue">
        <p class="cue-kicker" id="cue-kicker"></p>
        <div class="cue-name" id="cue-name"></div>
        <p class="cue-hint" id="cue-hint"></p>
      </div>
      <p class="play-score"><span id="combo">00</span> combo <span class="score-divider" aria-hidden="true"></span>
        <strong id="feedback"></strong></p>
    </div>

    <div class="result-actions">
      <div class="results">
        <div><span>Accuracy</span><strong id="accuracy"></strong></div>
        <div><span>Best combo</span><strong id="max-combo"></strong></div>
        <div><span>Score</span><strong id="score"></strong></div>
      </div>
      <div class="result-buttons">
        <button class="mild" type="button" id="home">Home</button>
        <button class="primary" type="button" id="retry"><span aria-hidden="true">↻</span> Retry</button>
      </div>
    </div>
  </main>

  <footer class="footer">
    <span>v0.1.0-poc</span>
    <span class="headphones"><span aria-hidden="true">♫</span> Headphones recommended</span>
  </footer>

  <dialog id="settings" class="dialog" aria-labelledby="settings-title">
    <div class="dialog-heading"><h2 id="settings-title">Settings</h2><button id="close-settings" class="mild close" aria-label="Close settings" type="button">×</button></div>
    <label class="sound">Sound <input id="sound" type="checkbox" role="switch" checked></label>
    <label class="offset" for="offset"><span>Timing offset</span> <output id="offset-value" for="offset">0 ms</output></label>
    <input id="offset" type="range" min="-${rhythm.offsetLimitMs}" max="${rhythm.offsetLimitMs}" value="0" step="5" aria-describedby="offset-help">
    <p id="offset-help">Use a positive offset if your inputs consistently land late.</p>
  </dialog>

  <dialog id="pause-dialog" class="dialog" aria-labelledby="pause-title">
    <h2 id="pause-title">Paused</h2>
    <p id="pause-text">Pick up where you left off.</p>
    <div class="result-buttons">
      <button class="mild" type="button" id="pause-home">Home</button>
      <button class="primary" type="button" id="resume">Resume</button>
    </div>
  </dialog>
</div>`;

function byId<T extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as T; }

type Screen = 'home' | 'play' | 'result';
type Session = 'idle' | 'loading' | 'playing' | 'paused';
const shell = document.querySelector<HTMLElement>('.shell')!;
const canvas = byId<HTMLCanvasElement>('fabric');
const renderer = new StitchRenderer(canvas, whale);
const audio = new AudioEngine(() => pause('Audio was interrupted. Resume to continue.'));
const settings = loadSettings();
const settingsDialog = byId<HTMLDialogElement>('settings');
const pauseDialog = byId<HTMLDialogElement>('pause-dialog');
const offset = byId<HTMLInputElement>('offset');
const sound = byId<HTMLInputElement>('sound');
const progress = byId<HTMLProgressElement>('progress');
const cueName = byId('cue-name');
const cueKicker = byId('cue-kicker');
const cueHint = byId('cue-hint');
const scoreFormat = new Intl.NumberFormat('en-US');
const number = (value: number) => scoreFormat.format(value);
const digits = (value: number) => String(value).padStart(2, '0');
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${digits(Math.floor(seconds % 60))}`;
const arrows: Record<string, Direction> = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' };

let best = loadRecord();
let screen: Screen = 'home';
let session: Session = 'idle';
let judge = new Judge(chart);
let cursor = 0;
let lastPaintedBeat = -1;
let feedback: { judgment: Judgment; time: number } | undefined;

const input = new PointerInput(shell, {
  enabled: () => session === 'playing',
  down: time => {
    const songTime = evaluateTime(time);
    const target = judge.target(songTime);
    if (target?.cue.kind !== 'tap' || judge.judgments[target.beat]) return false;
    evaluate(songTime, { kind: 'tap' });
    return true;
  },
  swipe: (time, x, y) => {
    const direction = swipeDirection(x, y);
    if (!direction) return false;
    if (session === 'playing') evaluate(evaluateTime(time), { kind: 'swipe', direction });
    return true;
  },
  release: (time, downTime, moved) => {
    if (session !== 'playing') return;
    if (moved) evaluate(evaluateTime(time), { kind: 'swipe' });
    else evaluate(evaluateTime(downTime), { kind: 'tap' });
  },
  drag: (x, y) => renderer.drag(x, y),
});

function write(id: string | HTMLElement, message: string) {
  const element = typeof id === 'string' ? byId(id) : id;
  if (element.textContent !== message) element.textContent = message;
}

function show(next: Screen) {
  screen = next;
  shell.dataset.screen = next;
  canvas.setAttribute('aria-label', {
    home: 'A silver needle and a loop of luminous thread on woven midnight cloth',
    play: 'Midnight cloth and the working needle',
    result: 'The Celestial Whale embroidery with your stitched and missed marks',
  }[next]);
}

function updateSettings() {
  sound.checked = !settings.muted;
  offset.value = String(settings.offsetMs);
  write('offset-value', `${settings.offsetMs > 0 ? '+' : ''}${settings.offsetMs} ms`);
  audio.setMuted(settings.muted);
}
updateSettings();

function showBest() { write('best', best ? number(best.points) : '—'); }
showBest();

function goHome() {
  session = 'idle';
  resetInput();
  audio.reset();
  if (pauseDialog.open) pauseDialog.close();
  show('home');
  byId<HTMLButtonElement>('play').focus({ preventScroll: true });
  renderer.cover();
}

function resetInput() {
  input.reset();
  renderer.reset();
}

async function start(resuming = false) {
  if (session === 'loading') return;
  if (!resuming) {
    cursor = 0;
    lastPaintedBeat = -1;
    feedback = undefined;
    judge = new Judge(chart);
    resetInput();
    audio.reset();
  }
  show('play');
  session = 'loading';
  if (pauseDialog.open) pauseDialog.close();
  (document.activeElement as HTMLElement | null)?.blur();
  draw();
  try {
    await audio.start(cursor);
    session = 'playing';
    if (document.hidden) pause('The game was paused when this tab went into the background.');
  } catch (error) {
    console.warn('STITCH audio could not start', error);
    session = 'playing';
    pause('Sound could not start. Select Resume to try again.');
  }
}

function pause(message = 'Pick up where you left off.') {
  if (screen !== 'play' || session !== 'playing') return;
  cursor = audio.pause();
  if (cursor >= totalSeconds) {
    finish();
    return;
  }
  session = 'paused';
  resetInput();
  write('pause-text', message);
  if (!document.hidden && !pauseDialog.open) pauseDialog.showModal();
}

function evaluateTime(time: number) {
  return audio.time(time) - countInSeconds - settings.offsetMs / 1000;
}

function evaluate(time: number, gesture: Gesture) {
  const judgment = judge.input(time, gesture);
  if (judgment) mark(judgment);
}

function mark(judgment: Judgment) {
  const now = performance.now();
  if (judgment.beat < lastPaintedBeat) return;
  lastPaintedBeat = judgment.beat;
  feedback = { judgment, time: now };
  renderer.feedback(judgment, now);
  if (judgment.grade !== 'miss') audio.playEffect(chart[judgment.beat].kind, judgment.grade === 'perfect');
}

function finish() {
  judge.advance(Infinity).forEach(mark);
  resetInput();
  session = 'idle';
  if (pauseDialog.open) pauseDialog.close();
  const { points, accuracy, maxCombo } = judge.score;
  const record = !best || points > best.points || (points === best.points && maxCombo > best.maxCombo);
  if (record) {
    best = { points, accuracy, maxCombo };
    saveRecord(best);
    showBest();
  }
  write('result-caption', record && points > 0 ? 'New best score' : 'Your finished embroidery');
  write('accuracy', `${(accuracy * 100).toFixed(1)}%`);
  write('max-combo', String(maxCombo));
  write('score', number(points));
  show('result');
  draw();
  byId<HTMLButtonElement>('retry').focus({ preventScroll: true });
}

function showCue(rawTime: number, current: Cue | undefined) {
  const preparing = rawTime < -0.24;
  const pull = current?.kind === 'swipe';
  cueName.dataset.kind = !preparing && pull ? 'swipe' : 'tap';
  if (session === 'loading') {
    write(cueKicker, '');
    write(cueName, 'Preparing audio…');
    write(cueHint, '');
    return;
  }
  if (preparing) {
    write(cueKicker, 'Get ready');
    write(cueName, String(Math.min(rhythm.countIn, Math.ceil(-rawTime / beatSeconds))));
    write(cueHint, 'Tap anywhere on the first beat.');
    return;
  }
  if (!current) {
    write(cueKicker, '');
    write(cueName, 'Finishing…');
    write(cueHint, '');
    return;
  }
  write(cueKicker, pull ? 'Pull the thread' : 'Place the needle');
  write(cueName, pull ? `${directions[current.direction].arrow}  Swipe ${current.direction}` : 'Tap');
  const instruction = current.stitch > 2 ? '' : pull ? 'Lift, then swipe anywhere on the next beat.' : 'Tap anywhere on the beat.';
  write(cueHint, instruction);
}

function draw(now = performance.now()) {
  if (screen === 'home') {
    renderer.cover();
    return;
  }
  if (screen === 'result') {
    renderer.play(judge, undefined, songSeconds, now, true);
    return;
  }

  const position = session === 'playing' ? audio.sample() : cursor;
  const rawTime = position - countInSeconds;
  const corrected = rawTime - settings.offsetMs / 1000;
  if (session === 'playing') {
    if (rawTime >= songSeconds) {
      finish();
      return;
    }
    judge.advance(corrected).forEach(mark);
  }
  const current = judge.nextCue(corrected);
  const elapsed = Math.max(0, rawTime);
  const progressValue = elapsed / songSeconds;
  progress.value = progressValue;
  progress.style.setProperty('--progress', `${progressValue * 100}%`);
  write('time', `${minutes(elapsed)} / ${minutes(Math.ceil(songSeconds))}`);
  const placed = whale.reduce((count, _, i) => {
    const stitch = judge.stitchQuality(i);
    return count + Number(stitch === 'perfect' || stitch === 'good');
  }, 0);
  write('stitched', digits(placed));
  write('combo', digits(judge.score.combo));
  const grade = feedback?.judgment.grade ?? '';
  const label = feedback && now - feedback.time < 660 ? grade : '';
  const result = byId('feedback');
  result.dataset.grade = label;
  write(result, label || '—');
  showCue(rawTime, current);
  renderer.play(judge, rawTime >= -beatSeconds ? current : undefined, rawTime, now);
}

function frame(now: number) {
  if (screen === 'play' && session === 'playing') draw(now);
  requestAnimationFrame(frame);
}
const resize = new ResizeObserver(() => {
  renderer.resize();
  draw();
});
resize.observe(canvas);
requestAnimationFrame(frame);

byId('play').addEventListener('click', () => void start());
byId('retry').addEventListener('click', () => void start());
byId('home').addEventListener('click', goHome);
byId('pause-home').addEventListener('click', goHome);
byId('resume').addEventListener('click', () => void start(true));
byId('pause-button').addEventListener('click', () => pause());
byId('settings-button').addEventListener('click', () => settingsDialog.showModal());
byId('close-settings').addEventListener('click', () => settingsDialog.close());
pauseDialog.addEventListener('cancel', event => event.preventDefault());
sound.addEventListener('change', () => {
  settings.muted = !sound.checked;
  updateSettings();
  saveSettings(settings);
});
offset.addEventListener('input', () => {
  settings.offsetMs = offset.valueAsNumber;
  updateSettings();
  saveSettings(settings);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause('The game was paused when this tab went into the background.');
  else if (session === 'paused' && !pauseDialog.open) pauseDialog.showModal();
});
window.addEventListener('pagehide', () => pause());
window.addEventListener('pageshow', () => {
  if (session === 'paused' && !pauseDialog.open && !document.hidden) pauseDialog.showModal();
});
window.addEventListener('keydown', event => {
  if (screen !== 'play' || event.repeat || event.target instanceof HTMLButtonElement) return;
  if (event.code === 'Escape' && session === 'playing') {
    pause();
    return;
  }
  if (session !== 'playing') return;
  const direction = arrows[event.code];
  if (event.code !== 'Space' && !direction) return;
  event.preventDefault();
  evaluate(evaluateTime(event.timeStamp), direction ? { kind: 'swipe', direction } : { kind: 'tap' });
});

show('home');
renderer.resize();
draw();
