/**
 * Canvas + Web Audio rhythm game engine.
 *
 * Timing:
 *   - Audio decoded via Web Audio API, played through an AudioBufferSourceNode.
 *   - Master clock is `audioCtx.currentTime - startAt`, giving sample-accurate
 *     song time regardless of frame rate.
 *
 * Input:
 *   - Keys 'd', 'f', 'j', 'k' map to lanes 0..3 by default.
 *   - Tap notes: press within HIT_WINDOW_MS of the note's time.
 *   - Hold notes: press on the head and keep holding until the tail.
 *     Early release = miss. Thanks to _suppress_under_holds on the backend,
 *     there are no stray taps inside a hold.
 *
 * Scoring:
 *   - Perfect: within PERFECT_MS of target  -> 1000 pts
 *   - Good:    within HIT_WINDOW_MS         -> 500 pts
 *   - Miss:    window missed                -> combo reset
 *
 * Animations:
 *   - Notes glow (shadowBlur) and have rounded corners.
 *   - Hold bodies have a gradient fill and brighten while being held.
 *   - On a hit: ring-expand effect at the judgment line in that lane,
 *     plus a floating judgment popup ("PERFECT" / "GOOD" / "MISS").
 *   - Combo renders big in the middle and pops in scale when it changes.
 *   - Lane flash: a soft gradient column on key press.
 */

import { Chart, Note } from '../models/chart.model';

export interface GameOptions {
  canvas: HTMLCanvasElement;
  chart: Chart;
  audioBuffer: AudioBuffer;
  travelMs?: number;
  laneKeys?: string[];
  onUpdate?: (state: GameState) => void;
  onEnd?: (state: GameState) => void;
  onSpeedChange?: (speed: number) => void;
}

export interface GameState {
  songTimeMs: number;
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  good: number;
  miss: number;
  running: boolean;
  paused: boolean;
  finished: boolean;
  speed: number;
}

type Quality = 'perfect' | 'good' | 'miss';
type NoteStatus = 'waiting' | 'holding' | 'done' | 'missed';

interface LiveNote extends Note {
  status: NoteStatus;
  hitAt?: number;
}

interface HitEffect {
  lane: number;
  startMs: number;
  quality: Quality;
}

interface Popup {
  lane: number;
  quality: Quality;
  startMs: number;
}

interface LaneFlash {
  startMs: number;
}

const PERFECT_MS = 60;
const HIT_WINDOW_MS = 130;
const HOLD_RELEASE_WINDOW_MS = 180;
const DEFAULT_TRAVEL_MS = 1400;
const KEYMAPS: Record<number, string[]> = {
  4: ['d', 'f', 'j', 'k'],
  5: ['d', 'f', ' ', 'j', 'k'],
  6: ['s', 'd', 'f', 'j', 'k', 'l'],
};
function defaultKeysFor(lanes: number): string[] {
  return KEYMAPS[lanes] ?? KEYMAPS[4];
}
function keyLabel(k: string): string {
  if (k === ' ') return 'SPC';
  return k.toUpperCase();
}
const SPEED_MIN = 1.0;
const SPEED_MAX = 20.0;
const SPEED_STEP = 0.5;
const COUNTDOWN_MS = 3000;   // pre-roll before audio starts

const HIT_EFFECT_DURATION = 420;
const POPUP_DURATION = 650;
const COMBO_BUMP_DURATION = 180;
const LANE_FLASH_DURATION = 180;

const COLOR = {
  perfect: '#39c5bb',
  good: '#ffd166',
  miss: '#ff5c7c',
  tap: '#39c5bb',
  hold: '#ff7eb6',
  holdActive: '#ffb3d1',
  judge: '#39c5bb',
  judgeDim: 'rgba(57,197,187,0.35)',
};

export class GameEngine {
  private ctx: CanvasRenderingContext2D;
  private audioCtx!: AudioContext;
  private audioSource?: AudioBufferSourceNode;
  private audioStart = 0;
  private rafId = 0;
  private notes: LiveNote[] = [];
  private pressed = new Set<number>();
  private keyListener?: (e: KeyboardEvent) => void;
  private keyUpListener?: (e: KeyboardEvent) => void;
  private resizeListener?: () => void;

  private hitEffects: HitEffect[] = [];
  private popups: Popup[] = [];
  private laneFlashes: Record<number, LaneFlash> = {};
  private lastComboBumpMs = -9999;
  private lastJudgePulseMs = -9999;

  readonly state: GameState = {
    songTimeMs: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    good: 0,
    miss: 0,
    running: false,
    paused: false,
    finished: false,
    speed: 5,
  };
  private travelMs = DEFAULT_TRAVEL_MS;

  constructor(private opts: GameOptions) {
    const ctx = opts.canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d context unavailable');
    this.ctx = ctx;
    this.notes = opts.chart.notes.map(n => ({ ...n, status: 'waiting' }));
    if (opts.travelMs && opts.travelMs > 0) {
      this.travelMs = opts.travelMs;
      this.state.speed = Math.round((7000 / opts.travelMs) * 2) / 2;
    }
    this.resizeCanvas();
  }

  async start() {
    this.audioCtx = new AudioContext();
    this.audioSource = this.audioCtx.createBufferSource();
    this.audioSource.buffer = this.opts.audioBuffer;
    this.audioSource.connect(this.audioCtx.destination);

    // Schedule audio to start after the countdown. Until then songTimeMs is
    // negative and the countdown overlay is drawn on the canvas.
    const when = this.audioCtx.currentTime + COUNTDOWN_MS / 1000;
    this.audioStart = when;
    this.audioSource.start(when);

    this.attachInput();
    this.state.running = true;
    this.state.finished = false;
    this.loop();
  }

  stop() {
    this.state.running = false;
    this.state.paused = false;
    cancelAnimationFrame(this.rafId);
    try { this.audioSource?.stop(); } catch { /* ignore */ }
    this.detachInput();
  }

  async pause() {
    if (!this.state.running || this.state.paused) return;
    this.state.paused = true;
    // Release any held lane keys so they don't register as 'still held' on resume.
    this.pressed.clear();
    try { await this.audioCtx.suspend(); } catch { /* ignore */ }
  }

  async resume() {
    if (!this.state.paused) return;
    try { await this.audioCtx.resume(); } catch { /* ignore */ }
    this.state.paused = false;
  }

  togglePause() {
    if (this.state.paused) this.resume();
    else this.pause();
  }

  private loop = () => {
    if (!this.state.running) return;

    if (!this.state.paused) {
      this.state.songTimeMs =
        (this.audioCtx.currentTime - this.audioStart) * 1000 - this.opts.chart.offsetMs;
      if (this.state.songTimeMs >= 0) this.processMisses();
    }
    this.render();

    this.opts.onUpdate?.(this.state);

    if (!this.state.paused && this.state.songTimeMs > this.opts.chart.durationMs + 1500) {
      this.state.finished = true;
      this.state.running = false;
      this.opts.onEnd?.(this.state);
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private processMisses() {
    const now = this.state.songTimeMs;
    for (const n of this.notes) {
      if (n.status === 'done' || n.status === 'missed') continue;

      if (n.status === 'waiting') {
        if (now - n.t > HIT_WINDOW_MS) {
          n.status = 'missed';
          this.registerMiss(n.lane);
        }
      } else if (n.status === 'holding') {
        const tailAt = n.t + (n.durationMs ?? 0);
        const laneHeld = this.pressed.has(n.lane);
        if (!laneHeld && now < tailAt - HOLD_RELEASE_WINDOW_MS) {
          n.status = 'missed';
          this.registerMiss(n.lane);
        } else if (now > tailAt + HOLD_RELEASE_WINDOW_MS) {
          n.status = 'missed';
          this.registerMiss(n.lane);
        } else if (!laneHeld && Math.abs(now - tailAt) <= HOLD_RELEASE_WINDOW_MS) {
          n.status = 'done';
          this.registerHit(Math.abs(now - tailAt), n.lane);
        }
      }
    }
  }

  private attachInput() {
    const keys = this.opts.laneKeys ?? defaultKeysFor(this.opts.chart.lanes);

    this.keyListener = (e) => {
      // Pause toggle
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        this.togglePause();
        return;
      }
      // Ignore all other input while paused.
      if (this.state.paused) return;
      // Speed hotkeys
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.adjustSpeed(SPEED_STEP);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.adjustSpeed(-SPEED_STEP);
        return;
      }
      const lane = keys.indexOf(e.key.toLowerCase());
      if (lane < 0) return;
      // Prevent Space scrolling, Backspace/arrow nav, etc. on any mapped key.
      e.preventDefault();
      if (this.pressed.has(lane)) return;
      this.pressed.add(lane);
      this.laneFlashes[lane] = { startMs: this.state.songTimeMs };
      this.handleLanePress(lane);
    };
    this.keyUpListener = (e) => {
      const lane = keys.indexOf(e.key.toLowerCase());
      if (lane < 0) return;
      e.preventDefault();
      this.pressed.delete(lane);
    };
    window.addEventListener('keydown', this.keyListener);
    window.addEventListener('keyup', this.keyUpListener);

    this.resizeListener = () => this.resizeCanvas();
    window.addEventListener('resize', this.resizeListener);
  }

  private detachInput() {
    if (this.keyListener) window.removeEventListener('keydown', this.keyListener);
    if (this.keyUpListener) window.removeEventListener('keyup', this.keyUpListener);
    if (this.resizeListener) window.removeEventListener('resize', this.resizeListener);
  }

  private handleLanePress(lane: number) {
    const now = this.state.songTimeMs;
    if (now < 0) return;  // countdown period, nothing to hit yet
    const candidate = this.notes.find(
      n =>
        n.status === 'waiting' &&
        n.lane === lane &&
        Math.abs(n.t - now) <= HIT_WINDOW_MS,
    );
    if (!candidate) return;

    const delta = Math.abs(candidate.t - now);
    if (candidate.type === 'hold') {
      candidate.status = 'holding';
      candidate.hitAt = now;
    } else {
      candidate.status = 'done';
    }
    this.registerHit(delta, lane);
  }

  private registerHit(deltaMs: number, lane: number) {
    const quality: Quality = deltaMs <= PERFECT_MS ? 'perfect' : 'good';
    if (quality === 'perfect') {
      this.state.perfect++;
      this.state.score += 1000;
    } else {
      this.state.good++;
      this.state.score += 500;
    }
    this.state.combo++;
    if (this.state.combo > this.state.maxCombo) this.state.maxCombo = this.state.combo;
    this.lastComboBumpMs = this.state.songTimeMs;
    this.lastJudgePulseMs = this.state.songTimeMs;

    this.hitEffects.push({ lane, startMs: this.state.songTimeMs, quality });
    this.popups.push({ lane, quality, startMs: this.state.songTimeMs });
  }

  private registerMiss(lane: number) {
    this.state.miss++;
    this.state.combo = 0;
    this.popups.push({ lane, quality: 'miss', startMs: this.state.songTimeMs });
  }

  private adjustSpeed(delta: number) {
    const next = Math.max(SPEED_MIN, Math.min(SPEED_MAX, +(this.state.speed + delta).toFixed(1)));
    if (next === this.state.speed) return;
    this.state.speed = next;
    this.travelMs = 7000 / next;
    this.opts.onSpeedChange?.(next);
  }

  private resizeCanvas() {
    const c = this.opts.canvas;
    const parent = c.parentElement;
    const w = parent?.clientWidth ?? 800;
    const h = parent?.clientHeight ?? 600;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  private render() {
    const ctx = this.ctx;
    const w = this.opts.canvas.clientWidth;
    const h = this.opts.canvas.clientHeight;
    const lanes = this.opts.chart.lanes;
    const laneWidth = w / lanes;
    const travelMs = this.travelMs;
    const judgeY = h - 100;
    const now = this.state.songTimeMs;

    // Background
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, w, h);

    // Lane columns + vertical dividers
    for (let i = 0; i < lanes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#111421' : '#141828';
      ctx.fillRect(i * laneWidth, 0, laneWidth, h);
    }
    ctx.strokeStyle = '#1b1f30';
    ctx.lineWidth = 1;
    for (let i = 1; i < lanes; i++) {
      ctx.beginPath();
      ctx.moveTo(i * laneWidth, 0);
      ctx.lineTo(i * laneWidth, h);
      ctx.stroke();
    }

    // Lane flashes (soft gradient column on key press)
    for (let i = 0; i < lanes; i++) {
      const flash = this.laneFlashes[i];
      if (!flash) continue;
      const age = now - flash.startMs;
      if (age > LANE_FLASH_DURATION) continue;
      const alpha = 0.35 * (1 - age / LANE_FLASH_DURATION);
      const grad = ctx.createLinearGradient(0, judgeY, 0, judgeY - 220);
      grad.addColorStop(0, `rgba(57,197,187,${alpha})`);
      grad.addColorStop(1, 'rgba(57,197,187,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(i * laneWidth, judgeY - 220, laneWidth, 220);
    }

    // Judgment line (thick, with a soft band behind and a pulse on hit)
    const pulseAge = now - this.lastJudgePulseMs;
    const pulse = pulseAge < 180 ? 1 - pulseAge / 180 : 0;

    // Soft band above the line to make the hit zone feel bigger
    const bandGrad = ctx.createLinearGradient(0, judgeY - 40, 0, judgeY + 10);
    bandGrad.addColorStop(0, 'rgba(57,197,187,0)');
    bandGrad.addColorStop(1, 'rgba(57,197,187,0.22)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, judgeY - 40, w, 50);

    // Main line (thicker, pulses on hit)
    ctx.strokeStyle = COLOR.judge;
    ctx.lineWidth = 7 + pulse * 5;
    ctx.shadowColor = COLOR.judge;
    ctx.shadowBlur = 18 + pulse * 22;
    ctx.beginPath();
    ctx.moveTo(0, judgeY);
    ctx.lineTo(w, judgeY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner bright core on top
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, judgeY);
    ctx.lineTo(w, judgeY);
    ctx.stroke();

    // Key hints
    const keys = this.opts.laneKeys ?? defaultKeysFor(this.opts.chart.lanes);
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < lanes; i++) {
      ctx.fillStyle = this.pressed.has(i) ? COLOR.judge : '#4b5066';
      ctx.fillText(keyLabel(keys[i] ?? ''), i * laneWidth + laneWidth / 2, judgeY + 40);
    }

    // Notes
    const minT = now - 200;
    const maxT = now + travelMs + 200;

    for (const n of this.notes) {
      if (n.status === 'done' || n.status === 'missed') continue;
      if (n.t > maxT) continue;

      const yHead = this.timeToY(n.t, now, travelMs, judgeY);

      // Hold body — modern multi-layer look:
      //   1. soft outer glow rectangle (shadowBlur fill)
      //   2. main body with horizontal gradient (darker at edges, bright center)
      //   3. bright glowing left/right rails
      //   4. moving scanline when being held, for a "live" feel
      //   5. end cap at the tail
      if (n.type === 'hold') {
        const tailT = n.t + (n.durationMs ?? 0);
        if (tailT < minT) continue;
        const yTail = this.timeToY(tailT, now, travelMs, judgeY);
        const bodyX = n.lane * laneWidth + laneWidth * 0.18;
        const bodyW = laneWidth * 0.64;
        const top = Math.min(yHead, yTail);
        const bot = Math.max(yHead, yTail);
        const h = bot - top;
        const isHeld = n.status === 'holding';

        // (1) outer glow
        ctx.save();
        ctx.shadowColor = '#ff7eb6';
        ctx.shadowBlur = isHeld ? 24 : 14;
        ctx.fillStyle = isHeld ? 'rgba(255,126,182,0.9)' : 'rgba(255,126,182,0.55)';
        this.roundRect(bodyX + 2, top + 2, bodyW - 4, Math.max(0, h - 4), 8);
        ctx.fill();
        ctx.restore();

        // (2) body with horizontal gradient
        const grad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
        if (isHeld) {
          grad.addColorStop(0, 'rgba(255,126,182,0.55)');
          grad.addColorStop(0.5, 'rgba(255,220,235,0.95)');
          grad.addColorStop(1, 'rgba(255,126,182,0.55)');
        } else {
          grad.addColorStop(0, 'rgba(255,126,182,0.25)');
          grad.addColorStop(0.5, 'rgba(255,170,205,0.7)');
          grad.addColorStop(1, 'rgba(255,126,182,0.25)');
        }
        ctx.fillStyle = grad;
        this.roundRect(bodyX, top, bodyW, h, 8);
        ctx.fill();

        // (3) glowing left and right rails
        ctx.save();
        ctx.shadowColor = '#ffb3d1';
        ctx.shadowBlur = isHeld ? 12 : 6;
        ctx.strokeStyle = isHeld ? 'rgba(255,255,255,0.95)' : 'rgba(255,220,235,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bodyX + 1, top + 4);
        ctx.lineTo(bodyX + 1, bot - 4);
        ctx.moveTo(bodyX + bodyW - 1, top + 4);
        ctx.lineTo(bodyX + bodyW - 1, bot - 4);
        ctx.stroke();
        ctx.restore();

        // (4) scanline when being held — a thin bright stripe sweeping downward
        if (isHeld && h > 20) {
          const period = 800;  // ms per sweep
          const t01 = ((now % period) / period);
          const stripeY = top + t01 * h;
          const stripeH = 6;
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(bodyX + 2, stripeY, bodyW - 4, stripeH);
        }

        // (5) end cap at the tail (only when the tail hasn't crossed the judge line)
        if (yTail < judgeY - 2) {
          ctx.save();
          ctx.shadowColor = '#ff7eb6';
          ctx.shadowBlur = 10;
          ctx.fillStyle = isHeld ? '#ffd3e5' : '#ff7eb6';
          this.roundRect(bodyX - 2, yTail - 4, bodyW + 4, 7, 3);
          ctx.fill();
          ctx.restore();
        }
      }

      // Head (tap or hold-head)
      const noteH = 22;
      const noteX = n.lane * laneWidth + laneWidth * 0.1;
      const noteW = laneWidth * 0.8;
      const noteY = yHead - noteH / 2;
      const headColor = n.type === 'hold' ? COLOR.hold : COLOR.tap;

      ctx.shadowColor = headColor;
      ctx.shadowBlur = 18;
      ctx.fillStyle = headColor;
      this.roundRect(noteX, noteY, noteW, noteH, 8);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Thin highlight stripe
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      this.roundRect(noteX + 4, noteY + 3, noteW - 8, 4, 2);
      ctx.fill();
    }

    // Hit effects (expanding ring at judge line)
    this.hitEffects = this.hitEffects.filter(e => now - e.startMs < HIT_EFFECT_DURATION);
    for (const e of this.hitEffects) {
      const age = now - e.startMs;
      const t = age / HIT_EFFECT_DURATION;
      const alpha = 1 - t;
      const radius = 18 + t * 70;
      const cx = e.lane * laneWidth + laneWidth / 2;
      ctx.strokeStyle = this.withAlpha(COLOR[e.quality], alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, judgeY, radius, 0, Math.PI * 2);
      ctx.stroke();

      // soft inner fill
      ctx.fillStyle = this.withAlpha(COLOR[e.quality], alpha * 0.25);
      ctx.beginPath();
      ctx.arc(cx, judgeY, radius * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Judgment popups (text floats up, fades out)
    this.popups = this.popups.filter(p => now - p.startMs < POPUP_DURATION);
    for (const p of this.popups) {
      const age = now - p.startMs;
      const t = age / POPUP_DURATION;
      const alpha = 1 - t;
      const yOffset = t * 50;
      const cx = p.lane * laneWidth + laneWidth / 2;
      const y = judgeY - 70 - yOffset;
      const scale = p.quality === 'perfect' ? 1.1 : 1.0;
      const size = Math.round(26 * scale);
      const label = p.quality.toUpperCase();

      ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = COLOR[p.quality];
      ctx.shadowBlur = 8 * alpha;
      ctx.fillStyle = this.withAlpha(COLOR[p.quality], alpha);
      ctx.fillText(label, cx, y);
      ctx.shadowBlur = 0;
    }

    // Big center combo
    if (this.state.combo > 1) {
      const bumpAge = now - this.lastComboBumpMs;
      const bumpT = bumpAge < COMBO_BUMP_DURATION ? 1 - bumpAge / COMBO_BUMP_DURATION : 0;
      const scale = 1 + bumpT * 0.25;
      const baseSize = 72;
      const size = Math.round(baseSize * scale);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
      ctx.shadowColor = '#ff7eb6';
      ctx.shadowBlur = 20 + bumpT * 20;
      ctx.fillStyle = `rgba(255,255,255,${0.9})`;
      ctx.fillText(String(this.state.combo), w / 2, h / 3);
      ctx.shadowBlur = 0;

      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(138,143,163,0.9)';
      ctx.fillText('COMBO', w / 2, h / 3 + 22);
      ctx.restore();
    }

    // Countdown overlay (rendered on the canvas before the song starts)
    if (this.state.songTimeMs < 500 && !this.state.paused) {
      ctx.fillStyle = 'rgba(11,13,18,0.5)';
      ctx.fillRect(0, 0, w, h);

      let label = '';
      let subLabel = '';
      let phaseT = 0;  // 0..1 within a 1-second phase
      if (this.state.songTimeMs < 0) {
        const n = Math.ceil(-this.state.songTimeMs / 1000);
        label = String(Math.min(3, Math.max(1, n)));
        phaseT = 1 - ((-this.state.songTimeMs) % 1000) / 1000;
        subLabel = 'Get ready';
      } else if (this.state.songTimeMs < 500) {
        label = 'GO!';
        phaseT = this.state.songTimeMs / 500;
      }

      if (label) {
        const alpha = label === 'GO!' ? 1 - phaseT : 1;
        const scale = 1 + phaseT * 0.6;
        const size = Math.round(140 * scale);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
        ctx.shadowColor = label === 'GO!' ? '#ff7eb6' : '#39c5bb';
        ctx.shadowBlur = 30;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fillText(label, w / 2, h / 2);
        ctx.shadowBlur = 0;
        if (subLabel) {
          ctx.font = '600 16px Inter, system-ui, sans-serif';
          ctx.fillStyle = `rgba(138,143,163,${alpha})`;
          ctx.fillText(subLabel, w / 2, h / 2 + 70);
        }
        ctx.restore();
      }
    }

    // PAUSED overlay (rendered on the canvas on top of everything)
    if (this.state.paused) {
      ctx.fillStyle = 'rgba(11,13,18,0.7)';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.font = '900 56px Inter, system-ui, sans-serif';
      ctx.shadowColor = '#39c5bb';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#39c5bb';
      ctx.fillText('PAUSED', w / 2, h / 2 - 10);
      ctx.shadowBlur = 0;
      ctx.font = '500 16px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#8a8fa3';
      ctx.fillText('Press Esc or P to resume', w / 2, h / 2 + 24);
    }

    // HUD (score + stats)
    ctx.textAlign = 'left';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#e6e8ef';
    ctx.fillText(`Score ${this.state.score.toLocaleString()}`, 16, 24);
    ctx.fillStyle = '#8a8fa3';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(
      `Perfect ${this.state.perfect}   Good ${this.state.good}   Miss ${this.state.miss}   Max combo ${this.state.maxCombo}`,
      16,
      44,
    );

    // Speed readout (top-right)
    ctx.textAlign = 'right';
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#e6e8ef';
    ctx.fillText(`Speed ${this.state.speed.toFixed(1)}x`, w - 16, 24);
    ctx.fillStyle = '#8a8fa3';
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillText('\u2191 / \u2193 to adjust', w - 16, 42);
  }

  private timeToY(noteT: number, nowMs: number, travelMs: number, judgeY: number): number {
    const progress = (noteT - nowMs) / travelMs;
    return judgeY - progress * judgeY;
  }

  private withAlpha(hex: string, alpha: number): string {
    // hex like "#39c5bb"
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const a = Math.max(0, Math.min(1, alpha));
    return `rgba(${r},${g},${b},${a})`;
  }
}
