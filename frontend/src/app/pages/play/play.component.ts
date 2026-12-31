import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { GameEngine, GameState } from '../../game/game-engine';
import { Chart } from '../../models/chart.model';

const SPEED_KEY = 'rhythm.noteSpeed';
const DEFAULT_SPEED = 15;  // 1 (slow) .. 20 (fast)

@Component({
  selector: 'app-play',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="wrap">
      <div class="stage">
        <canvas #canvas></canvas>
        @if (started() && !paused() && !finished()) {
          <button class="pause-btn" (click)="pauseGame()" aria-label="Pause" title="Pause (Esc)">
            <svg viewBox="0 0 24 24" fill="none" width="18" height="18">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/>
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>
            </svg>
            <span>Pause</span>
          </button>
        }
      </div>
      @if (!started()) {
        <div class="overlay">
          <h2>Ready?</h2>
          <p>Keys: <b>D F J K</b> · Pause with <b>Esc</b> or <b>P</b></p>
          <div class="speed">
            <div class="speed-head">
              <span class="speed-label">Note speed</span>
              <span class="speed-value">{{ speed().toFixed(1) }}</span>
            </div>
            <input
              class="speed-range"
              type="range"
              min="1" max="20" step="0.5"
              [ngModel]="speed()"
              (ngModelChange)="onSpeedChange($event)"
              [style.--pct.%]="(speed() - 1) / 19 * 100"
            />
            <div class="speed-scale">
              <span>Slow</span>
              <span>Fast</span>
            </div>
          </div>
          <button class="primary" #startBtn (click)="start(); startBtn.blur()" [disabled]="!ready()">
            {{ ready() ? 'Start' : 'Loading...' }}
          </button>
        </div>
      }
      @if (paused() && !finished()) {
        <div class="overlay">
          <h2>Paused</h2>
          <div class="btn-row">
            <button class="primary" (click)="resumeGame()">Resume</button>
            <button (click)="retryGame()">Retry</button>
            <button class="ghost" (click)="quitGame()">Quit to songs</button>
          </div>
          <p>Press <b>Esc</b> or <b>P</b> to resume</p>
        </div>
      }
      @if (finished()) {
        <div class="overlay">
          <h2>FINISHED</h2>
          <div class="final-stats">
            <div class="final-stat score"><div class="l">Score</div><div class="n">{{ finalState()?.score }}</div></div>
            <div class="final-stat"><div class="l">Max combo</div><div class="n">{{ finalState()?.maxCombo }}</div></div>
            <div class="final-stat perfect"><div class="l">Perfect</div><div class="n">{{ finalState()?.perfect }}</div></div>
            <div class="final-stat good"><div class="l">Good</div><div class="n">{{ finalState()?.good }}</div></div>
            <div class="final-stat miss"><div class="l">Miss</div><div class="n">{{ finalState()?.miss }}</div></div>
          </div>
          <button class="primary" (click)="back()">Back to songs</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .wrap { position: relative; }
    .stage {
      position: relative;
      width: 100%;
      height: 76vh;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      overflow: hidden;
      box-shadow: var(--shadow-md);
    }
    canvas { display: block; width: 100%; height: 100%; }
    .overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 18px;
      background: rgba(11,13,18,0.88);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border-radius: var(--radius-lg);
      padding: 36px;
      animation: fadeIn 180ms ease-out;
    }
    .overlay h2 {
      margin: 0;
      font-size: 36px;
      font-weight: 800;
      letter-spacing: 1px;
      background: var(--gradient-brand);
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .overlay p { margin: 0; color: var(--muted); }
    .overlay b { color: var(--accent); }
    .overlay button { min-width: 180px; justify-content: center; }
    .final-stats {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      justify-content: center;
      margin: 8px 0;
    }
    .final-stat {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 12px 18px;
      min-width: 100px;
      text-align: center;
    }
    .final-stat .l { color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
    .final-stat .n { font-size: 22px; font-weight: 700; margin-top: 2px; }
    .final-stat.score .n { background: var(--gradient-brand); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
    .final-stat.perfect .n { color: var(--accent); }
    .final-stat.good .n { color: var(--accent-3); }
    .final-stat.miss .n { color: var(--danger); }
    .speed {
      width: 340px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 18px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
    }
    .speed label {
      display: flex;
      flex-direction: column;
      gap: 8px;
      color: var(--muted);
      font-size: 13px;
    }
    .speed label span b { color: var(--accent); font-size: 15px; }
    .speed input[type=range] { width: 100%; }
    .speed small { color: var(--dim); font-size: 11px; }
    .pause-btn {
      position: absolute;
      top: 14px;
      right: 14px;
      padding: 8px 14px;
      background: rgba(11,13,18,0.7);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid var(--border-strong);
      color: var(--text);
      font-size: 13px;
      border-radius: var(--radius-sm);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      z-index: 2;
    }
    .pause-btn:hover { border-color: var(--accent); color: var(--accent); }
    .pause-btn svg { color: currentColor; }
    .error {
      color: var(--danger);
      max-width: 360px;
      text-align: center;
      font-size: 13px;
      padding: 10px 14px;
      background: rgba(255,92,124,0.08);
      border: 1px solid rgba(255,92,124,0.3);
      border-radius: var(--radius-sm);
    }
    .btn-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      justify-content: center;
    }
    .btn-row button { min-width: 140px; justify-content: center; }

    /* Speed card */
    .speed-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .speed-label {
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.1em;
      font-size: 11px;
      font-weight: 600;
    }
    .speed-value {
      font-size: 32px;
      font-weight: 800;
      background: var(--gradient-brand);
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
      line-height: 1;
    }
    .speed-scale {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--dim);
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }

    /* Custom range slider */
    .speed-range {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 24px;
      padding: 0;
      background: transparent;
      border: none;
      cursor: pointer;
      --pct: 50%;
    }
    .speed-range:focus { outline: none; box-shadow: none; }
    .speed-range::-webkit-slider-runnable-track {
      height: 8px;
      border-radius: 4px;
      background:
        linear-gradient(to right,
          var(--accent) 0%,
          var(--accent-2) var(--pct, 50%),
          rgba(255,255,255,0.08) var(--pct, 50%),
          rgba(255,255,255,0.08) 100%);
      box-shadow: inset 0 1px 2px rgba(0,0,0,0.3);
    }
    .speed-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      border: 3px solid var(--accent);
      margin-top: -6px;
      box-shadow: 0 0 0 6px rgba(57,197,187,0.12), 0 3px 10px rgba(0,0,0,0.4);
      cursor: pointer;
      transition: transform var(--transition), box-shadow var(--transition);
    }
    .speed-range:hover::-webkit-slider-thumb,
    .speed-range:focus::-webkit-slider-thumb { transform: scale(1.1); box-shadow: 0 0 0 8px rgba(57,197,187,0.2), 0 4px 14px rgba(0,0,0,0.4); }
    .speed-range::-moz-range-track { height: 8px; border-radius: 4px; background: rgba(255,255,255,0.08); }
    .speed-range::-moz-range-progress { height: 8px; border-radius: 4px; background: var(--gradient-brand); }
    .speed-range::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 3px solid var(--accent); box-shadow: 0 0 0 6px rgba(57,197,187,0.12), 0 3px 10px rgba(0,0,0,0.4); cursor: pointer; }

  `],
})
export class PlayComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  chart = signal<Chart | null>(null);
  audioBuffer = signal<AudioBuffer | null>(null);
  ready = signal(false);
  started = signal(false);
  finished = signal(false);
  finalState = signal<GameState | null>(null);
  speed = signal<number>(this.loadSpeed());
  paused = signal(false);
  loadError = signal('');

  private engine?: GameEngine;
  private chartId = '';

  async ngOnInit() {
    this.chartId = this.route.snapshot.paramMap.get('chartId') ?? '';
    if (!this.chartId) return;

    this.api.getChart(this.chartId).subscribe({
      next: (chart) => {
        this.chart.set(chart);
        this.api.getChartAudio(this.chartId).subscribe({
          next: async (arr) => {
            try {
              const ctx = new AudioContext();
              const buf = await ctx.decodeAudioData(arr.slice(0));
              await ctx.close();
              this.audioBuffer.set(buf);
              this.ready.set(true);
            } catch (err) {
              this.loadError.set('Could not decode audio: ' + (err as Error).message);
            }
          },
          error: (err) => {
            this.loadError.set(
              'Could not load audio (status ' + err.status + '). ' +
              (err.status === 401 ? 'Try logging out and back in.' : 'Check the backend logs.'),
            );
          },
        });
      },
      error: (err) => {
        this.loadError.set(
          'Could not load chart (status ' + err.status + '). ' +
          (err.status === 404 ? 'The chart may have been deleted.' : 'Check the backend logs.'),
        );
      },
    });
  }

  ngOnDestroy() {
    this.engine?.stop();
  }

  onSpeedChange(v: number) {
    this.speed.set(v);
    try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* ignore */ }
  }

  private loadSpeed(): number {
    try {
      const raw = localStorage.getItem(SPEED_KEY);
      if (!raw) return DEFAULT_SPEED;
      const n = parseFloat(raw);
      if (isNaN(n) || n < 1 || n > 20) return DEFAULT_SPEED;
      return n;
    } catch {
      return DEFAULT_SPEED;
    }
  }

  /** Map speed slider (1..10) to travel time (ms). Higher speed = shorter travel. */
  private speedToTravelMs(speed: number): number {
    return Math.round(7000 / speed);  // speed 5 -> 1400ms (the previous default)
  }

  start() {
    const chart = this.chart();
    const buf = this.audioBuffer();
    if (!chart || !buf) return;

    this.engine = new GameEngine({
      canvas: this.canvasRef.nativeElement,
      chart,
      audioBuffer: buf,
      travelMs: this.speedToTravelMs(this.speed()),
      onSpeedChange: (newSpeed) => {
        this.speed.set(newSpeed);
        try { localStorage.setItem(SPEED_KEY, String(newSpeed)); } catch { /* ignore */ }
      },
      onUpdate: (state) => {
        if (state.paused !== this.paused()) this.paused.set(state.paused);
      },
      onEnd: (state) => {
        this.finalState.set({ ...state });
        this.finished.set(true);
        this.api
          .submitScore({
            chart_id: this.chartId,
            score: state.score,
            max_combo: state.maxCombo,
            perfect: state.perfect,
            good: state.good,
            miss: state.miss,
          })
          .subscribe({ error: () => {} });
      },
    });
    this.engine.start();
    this.started.set(true);
  }

  back() {
    this.router.navigate(['/songs']);
  }

  pauseGame() {
    this.engine?.pause();
  }

  resumeGame() {
    this.engine?.resume();
  }

  quitGame() {
    this.engine?.stop();
    this.router.navigate(['/songs']);
  }

  retryGame() {
    this.engine?.stop();
    this.engine = undefined;
    // Reset overlay state so the correct screen shows during the brief gap
    this.paused.set(false);
    this.finished.set(false);
    this.finalState.set(null);
    // Re-create and start a fresh engine (countdown will play again)
    this.start();
  }
}
