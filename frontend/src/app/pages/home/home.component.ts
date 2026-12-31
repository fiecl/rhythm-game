import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="hero">
      <div class="eyebrow">
        <span class="dot"></span>
        <span>Self-hosted rhythm game</span>
      </div>
      <h1 class="title">RHYTHM</h1>
      <p class="tag">Drop an MP3. Hit the beats. Beat your best.</p>
      <div class="cta">
        @if (auth.isLoggedIn()) {
          <a routerLink="/upload"><button class="primary">Upload a song</button></a>
          <a routerLink="/songs"><button>Browse songs</button></a>
        } @else {
          <a routerLink="/register"><button class="primary">Create an account</button></a>
          <a routerLink="/login"><button>Log in</button></a>
        }
      </div>
    </section>

    <section class="features">
      <div class="feature">
        <div class="icon icon-upload">
          <svg viewBox="0 0 24 24" fill="none"><path d="M12 15V3m0 0l-4 4m4-4l4 4M5 15v4a2 2 0 002 2h10a2 2 0 002-2v-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <h3>Upload any track</h3>
        <p>MP3, WAV, OGG, FLAC. Everything stays on your machine — no uploads to the cloud.</p>
      </div>
      <div class="feature">
        <div class="icon icon-chart">
          <svg viewBox="0 0 24 24" fill="none"><path d="M4 19V5m0 14h16m-11-5l3-3 3 3 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <h3>Auto-generated charts</h3>
        <p>Beat tracking, onset detection, and spectral analysis build a playable chart for every song in four difficulty tiers.</p>
      </div>
      <div class="feature">
        <div class="icon icon-trophy">
          <svg viewBox="0 0 24 24" fill="none"><path d="M8 21h8m-4-4v4m-6-9a6 6 0 0012 0V4H6v8zM6 7H3v2a3 3 0 003 3m12-5h3v2a3 3 0 01-3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <h3>Track your scores</h3>
        <p>Per-user profile with best scores per chart, accuracy, play count, and max combo.</p>
      </div>
    </section>

    <section class="howto">
      <h2>How it works</h2>
      <ol>
        <li><span>1</span>Create an account</li>
        <li><span>2</span>Upload an audio file</li>
        <li><span>3</span>Pick a chart and difficulty</li>
        <li><span>4</span>Press your lane keys to hit notes. <b>Esc</b> to pause.</li>
      </ol>
    </section>
  `,
  styles: [`
    .hero {
      text-align: center;
      padding: 70px 0 30px;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--muted);
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--panel);
      margin-bottom: 20px;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .eyebrow .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 10px var(--accent);
    }
    .title {
      font-size: clamp(60px, 10vw, 110px);
      margin: 0;
      letter-spacing: 12px;
      font-weight: 900;
      background: linear-gradient(135deg, #39c5bb 0%, #a6f0eb 40%, #ff7eb6 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      line-height: 1;
    }
    .tag {
      color: var(--muted);
      font-size: 18px;
      margin-top: 18px;
    }
    .cta {
      margin-top: 32px;
      display: flex;
      gap: 12px;
      justify-content: center;
      flex-wrap: wrap;
    }

    .features {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin: 60px 0 40px;
    }
    .feature {
      background: var(--gradient-panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 24px;
      transition: border-color var(--transition), transform var(--transition);
    }
    .feature:hover {
      border-color: var(--border-strong);
      transform: translateY(-2px);
    }
    .feature h3 { color: var(--text); margin-top: 14px; }
    .feature p { color: var(--muted); margin: 0; font-size: 14px; }
    .icon {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .icon svg { width: 22px; height: 22px; }
    .icon-upload { background: rgba(57,197,187,0.15); color: var(--accent); }
    .icon-chart  { background: rgba(255,126,182,0.15); color: var(--accent-2); }
    .icon-trophy { background: rgba(255,209,102,0.15); color: var(--accent-3); }

    .howto {
      max-width: 620px;
      margin: 20px auto 40px;
    }
    .howto h2 { text-align: center; }
    .howto ol {
      list-style: none;
      padding: 0;
      margin: 20px 0 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .howto li {
      display: flex;
      align-items: center;
      gap: 14px;
      color: var(--muted);
      padding: 12px 16px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
    }
    .howto li span {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: rgba(57,197,187,0.15);
      color: var(--accent);
      font-weight: 700;
      font-size: 13px;
      flex-shrink: 0;
    }
    .howto b { color: var(--accent); }
  `],
})
export class HomeComponent {
  auth = inject(AuthService);
}
