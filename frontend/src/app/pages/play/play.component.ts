import { Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { GameEngine, GameState } from '../../game/game-engine';
import { Chart } from '../../models/chart.model';

const SPEED_KEY = 'rhythm.noteSpeed';
const DEFAULT_SPEED = 5;   // 1 (slow) .. 10 (fast)

@Component({
  selector: 'app-play',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="wrap">
      <div class="stage">
        <canvas #canvas></canvas>
      </div>
      @if (!started()) {
        <div class="overlay">
          <h2>Ready?</h2>
          <p>Keys: <b>D F J K</b></p>
          <div class="speed">
            <label>
              <span>Note speed: <b>{{ speed().toFixed(1) }}</b></span>
              <input
                type="range"
                min="1" max="10" step="0.5"
                [ngModel]="speed()"
                (ngModelChange)="onSpeedChange($event)"
              />
              <small>Higher = notes travel faster to the line.</small>
            </label>
          </div>
          <button class="primary" #startBtn (click)="start(); startBtn.blur()" [disabled]="!ready()">
            {{ ready() ? 'Start' : 'Loading...' }}
          </button>
        </div>
      }
      @if (finished()) {
        <div class="overlay">
          <h2>Finished</h2>
          <p>Score: {{ finalState()?.score }}</p>
          <p>Max combo: {{ finalState()?.maxCombo }}</p>
          <p>Perfect {{ finalState()?.perfect }} · Good {{ finalState()?.good }} · Miss {{ finalState()?.miss }}</p>
          <button (click)="back()">Back to songs</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .wrap { position: relative; }
    .stage {
      width: 100%;
      height: 75vh;
      background: #0b0d12;
      border: 1px solid #202435;
      border-radius: 10px;
      overflow: hidden;
    }
    canvas { display: block; width: 100%; height: 100%; }
    .overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 16px;
      background: rgba(11,13,18,0.85);
      border-radius: 10px;
      padding: 32px;
    }
    .overlay h2 { margin: 0; color: var(--accent); }
    .overlay p { margin: 0; color: var(--muted); }
    .overlay b { color: var(--accent); }
    .speed {
      width: 320px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .speed label {
      display: flex;
      flex-direction: column;
      gap: 6px;
      color: var(--muted);
      font-size: 14px;
    }
    .speed input[type=range] {
      width: 100%;
      accent-color: var(--accent);
    }
    .speed small { color: #4b5066; font-size: 12px; }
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

  private engine?: GameEngine;
  private chartId = '';

  async ngOnInit() {
    this.chartId = this.route.snapshot.paramMap.get('chartId') ?? '';
    if (!this.chartId) return;

    this.api.getChart(this.chartId).subscribe(async (chart) => {
      this.chart.set(chart);
      const resp = await fetch(this.api.chartAudioUrl(this.chartId));
      const arr = await resp.arrayBuffer();
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(arr);
      await ctx.close();
      this.audioBuffer.set(buf);
      this.ready.set(true);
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
      if (isNaN(n) || n < 1 || n > 10) return DEFAULT_SPEED;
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
      onEnd: (state) => {
        this.finalState.set({ ...state });
        this.finished.set(true);
        this.api
          .submitScore({
            chart_id: this.chartId,
            player: 'guest',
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
}
