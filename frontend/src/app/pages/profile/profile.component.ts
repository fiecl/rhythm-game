import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AuthService, User } from '../../services/auth.service';

const API_BASE = 'http://localhost:8003';

interface BestScore {
  chart_id: string;
  song_id: string;
  song_title: string;
  difficulty: string;
  style: string;
  lanes: number;
  best_score: number;
  max_combo: number;
  perfect: number;
  good: number;
  miss: number;
  play_count: number;
  last_played: string;
}

interface UserProfile {
  user: User;
  songs_count: number;
  total_plays: number;
  total_score: number;
  perfect_count: number;
  good_count: number;
  miss_count: number;
  best_scores: BestScore[];
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [RouterLink, DecimalPipe, DatePipe],
  template: `
    @if (profile(); as p) {
      <section class="hero">
        <div class="avatar-xl">{{ p.user.username.charAt(0).toUpperCase() }}</div>
        <div>
          <h2>{{ p.user.username }}</h2>
          <p class="sub">Joined {{ p.user.created_at | date: 'mediumDate' }}</p>
        </div>
      </section>

      <section class="stat-grid">
        <div class="stat stat-feature">
          <div class="l">Accuracy</div>
          <div class="n">{{ accuracy() | number: '1.1-1' }}<span class="suffix">%</span></div>
          <div class="bar">
            <div class="bar-fill" [style.width.%]="accuracy()"></div>
          </div>
        </div>
        <div class="stat">
          <div class="l">Songs</div>
          <div class="n">{{ p.songs_count }}</div>
        </div>
        <div class="stat">
          <div class="l">Total plays</div>
          <div class="n">{{ p.total_plays }}</div>
        </div>
        <div class="stat">
          <div class="l">Total score</div>
          <div class="n">{{ p.total_score | number }}</div>
        </div>
        <div class="stat">
          <div class="l perfect">Perfect</div>
          <div class="n perfect">{{ p.perfect_count | number }}</div>
        </div>
        <div class="stat">
          <div class="l good">Good</div>
          <div class="n good">{{ p.good_count | number }}</div>
        </div>
        <div class="stat">
          <div class="l miss">Miss</div>
          <div class="n miss">{{ p.miss_count | number }}</div>
        </div>
      </section>

      <h3>Best scores</h3>
      @if (p.best_scores.length === 0) {
        <p class="empty">No plays yet. <a routerLink="/songs">Pick a song</a> and get started.</p>
      }
      <div class="rows">
        @for (b of p.best_scores; track b.chart_id; let idx = $index) {
          <a class="row" [routerLink]="['/play', b.chart_id]">
            <div class="rank">{{ idx + 1 }}</div>
            <div class="row-left">
              <div class="title">{{ b.song_title }}</div>
              <div class="meta">
                <span class="chip" [class]="diffClass(b.difficulty)">{{ b.difficulty }}</span>
                <span class="chip muted">{{ b.lanes }}L</span>
                <span class="chip muted">{{ b.style === 'taps_only' ? 'taps' : 'hybrid' }}</span>
                <span class="meta-dim">· {{ b.play_count }}× · last {{ b.last_played | date: 'shortDate' }}</span>
              </div>
            </div>
            <div class="row-right">
              <div class="score">{{ b.best_score | number }}</div>
              <div class="meta-dim">
                combo <b>{{ b.max_combo }}</b> ·
                <span class="perfect">{{ b.perfect }}</span>/<span class="good">{{ b.good }}</span>/<span class="miss">{{ b.miss }}</span>
              </div>
            </div>
          </a>
        }
      </div>
    } @else if (error()) {
      <p class="error">{{ error() }}</p>
    } @else {
      <p>Loading...</p>
    }
  `,
  styles: [`
    .hero {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: 12px 0 24px;
    }
    .avatar-xl {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      background: var(--gradient-brand);
      color: var(--bg);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
      font-weight: 800;
      box-shadow: var(--shadow-glow);
    }
    .hero h2 { margin: 0; font-size: 30px; }
    .sub { color: var(--muted); margin: 2px 0 0; }

    .stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin: 20px 0 36px;
    }
    .stat {
      background: var(--gradient-panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 16px 18px;
    }
    .stat .n { font-size: 24px; font-weight: 700; margin-top: 4px; }
    .stat .l { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }

    .stat-feature {
      grid-column: span 2;
      background: linear-gradient(135deg, rgba(57,197,187,0.1), rgba(255,126,182,0.08));
      border-color: rgba(57,197,187,0.3);
    }
    .stat-feature .n { font-size: 36px; background: var(--gradient-brand); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
    .suffix { font-size: 18px; margin-left: 2px; opacity: 0.7; }
    .bar {
      height: 6px;
      background: rgba(255,255,255,0.05);
      border-radius: 3px;
      overflow: hidden;
      margin-top: 10px;
    }
    .bar-fill {
      height: 100%;
      background: var(--gradient-brand);
      border-radius: 3px;
      transition: width 500ms cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    .n.perfect, .l.perfect { color: var(--accent); }
    .n.good, .l.good { color: var(--accent-3); }
    .n.miss, .l.miss { color: var(--danger); }

    h3 { margin: 24px 0 12px; }
    .empty { color: var(--muted); }
    .error { color: var(--danger); }

    .rows { display: flex; flex-direction: column; gap: 8px; }
    .row {
      display: grid;
      grid-template-columns: 32px 1fr auto;
      align-items: center;
      gap: 14px;
      background: var(--gradient-panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 14px 18px;
      color: var(--text);
      transition: border-color var(--transition), transform var(--transition);
    }
    .row:hover { border-color: var(--accent); transform: translateX(2px); text-decoration: none; }
    .rank {
      font-size: 14px;
      font-weight: 700;
      color: var(--muted);
      text-align: center;
    }
    .title { font-weight: 600; }
    .meta { margin-top: 4px; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .meta-dim { color: var(--muted); font-size: 12px; }
    .score { font-size: 22px; font-weight: 700; color: var(--accent); text-align: right; }
    .perfect { color: var(--accent); }
    .good { color: var(--accent-3); }
    .miss { color: var(--danger); }
    .meta-dim b { color: var(--text); }

    .chip.easy    { background: rgba(147,207,139,0.12); color: #93cf8b; border-color: rgba(147,207,139,0.35); }
    .chip.hard    { background: rgba(255,209,102,0.12); color: var(--accent-3); border-color: rgba(255,209,102,0.35); }
    .chip.expert  { background: rgba(255,126,182,0.12); color: var(--accent-2); border-color: rgba(255,126,182,0.35); }
    .chip.master  { background: rgba(255,92,124,0.14); color: var(--danger); border-color: rgba(255,92,124,0.4); }
  `],
})
export class ProfileComponent implements OnInit {
  private http = inject(HttpClient);

  profile = signal<UserProfile | null>(null);
  error = signal('');

  ngOnInit() {
    this.http.get<UserProfile>(`${API_BASE}/users/me/profile`).subscribe({
      next: (p) => this.profile.set(p),
      error: (err) => this.error.set(err?.error?.detail ?? 'Failed to load profile'),
    });
  }

  accuracy(): number {
    const p = this.profile();
    if (!p) return 0;
    const total = p.perfect_count + p.good_count + p.miss_count;
    if (total === 0) return 0;
    return ((p.perfect_count + p.good_count * 0.5) / total) * 100;
  }

  diffClass(diff: string): string {
    return ['easy', 'normal', 'hard', 'expert', 'master'].includes(diff) ? diff : '';
  }
}
