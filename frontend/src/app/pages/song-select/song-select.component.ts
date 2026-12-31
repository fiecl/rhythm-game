import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ChartMeta, Song } from '../../models/chart.model';

const DIFF_ORDER: Record<string, number> = {
  easy: 0, normal: 1, hard: 2, expert: 3, master: 4,
};
const DIFF_CLASS: Record<string, string> = {
  easy: 'easy', normal: 'normal', hard: 'hard', expert: 'expert', master: 'master',
};

@Component({
  selector: 'app-song-select',
  standalone: true,
  imports: [RouterLink, FormsModule, DecimalPipe],
  template: `
    <div class="head">
      <div>
        <h2>Your songs</h2>
        <p class="sub">{{ songs().length }} songs · {{ totalCharts() }} charts</p>
      </div>
      <div class="search">
        <svg viewBox="0 0 24 24" fill="none" width="16" height="16"><path d="M21 21l-4.3-4.3M10 18a8 8 0 100-16 8 8 0 000 16z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input type="text" placeholder="Search songs..." [(ngModel)]="query" />
      </div>
    </div>

    @if (songs().length === 0) {
      <div class="empty">
        <p>No songs yet.</p>
        <a routerLink="/upload"><button class="primary">Upload your first song</button></a>
      </div>
    }

    <div class="grid">
      @for (song of filtered(); track song.id) {
        <div class="song-card">
          <div class="art" [style.background]="artGradient(song.title)">
            <span class="initials">{{ initials(song.title) }}</span>
          </div>
          <div class="body">
            <div class="title" [title]="song.title">{{ song.title }}</div>
            <div class="artist">{{ song.artist || 'Unknown artist' }}</div>
            <div class="meta">
              @if (song.bpm) { <span class="chip muted">{{ song.bpm | number: '1.0-1' }} BPM</span> }
              @if (song.duration_s) { <span class="chip muted">{{ formatDuration(song.duration_s) }}</span> }
            </div>
            <div class="charts">
              @for (chart of sortedCharts(song.id); track chart.id) {
                <a [routerLink]="['/play', chart.id]" class="chart-chip" [class]="diffClass(chart.difficulty)">
                  <span class="diff">{{ chart.difficulty }}</span>
                  <span class="sep">·</span>
                  <span class="lanes">{{ chart.lanes }}L</span>
                  <span class="sep">·</span>
                  <span class="notes">{{ chart.note_count }}</span>
                </a>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    .sub { color: var(--muted); margin: 4px 0 0; font-size: 14px; }
    .search {
      position: relative;
      width: 260px;
    }
    .search svg {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--muted);
    }
    .search input { padding-left: 34px; }

    .empty {
      text-align: center;
      padding: 60px 0;
      color: var(--muted);
    }
    .empty p { margin-bottom: 20px; font-size: 16px; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }
    .song-card {
      background: var(--gradient-panel);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color var(--transition), transform var(--transition), box-shadow var(--transition);
    }
    .song-card:hover {
      border-color: var(--border-strong);
      transform: translateY(-3px);
      box-shadow: var(--shadow-md);
    }
    .art {
      aspect-ratio: 2 / 1;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
    }
    .art::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, transparent 50%, rgba(11,13,18,0.5));
    }
    .initials {
      font-size: 48px;
      font-weight: 800;
      letter-spacing: 1px;
      color: rgba(255,255,255,0.92);
      text-shadow: 0 4px 20px rgba(0,0,0,0.3);
      z-index: 1;
    }

    .body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 8px; }
    .title {
      font-weight: 700;
      font-size: 16px;
      color: var(--text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .artist { color: var(--muted); font-size: 13px; }
    .meta { display: flex; gap: 6px; flex-wrap: wrap; }

    .charts {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }
    .chart-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      border: 1px solid var(--border-strong);
      background: var(--bg-elev);
      color: var(--muted);
      text-transform: capitalize;
      transition: all var(--transition);
    }
    .chart-chip:hover { transform: translateY(-1px); color: var(--text); }
    .chart-chip .sep { opacity: 0.4; }
    .chart-chip.easy    { border-color: rgba(147, 207, 139, 0.35); }
    .chart-chip.easy    .diff { color: #93cf8b; }
    .chart-chip.normal  { border-color: rgba(57, 197, 187, 0.4); }
    .chart-chip.normal  .diff { color: var(--accent); }
    .chart-chip.hard    { border-color: rgba(255, 209, 102, 0.4); }
    .chart-chip.hard    .diff { color: var(--accent-3); }
    .chart-chip.expert  { border-color: rgba(255, 126, 182, 0.4); }
    .chart-chip.expert  .diff { color: var(--accent-2); }
    .chart-chip.master  {
      border-color: rgba(255, 92, 124, 0.5);
      background: rgba(255, 92, 124, 0.08);
    }
    .chart-chip.master  .diff { color: var(--danger); }
  `],
})
export class SongSelectComponent implements OnInit {
  private api = inject(ApiService);

  songs = signal<Song[]>([]);
  chartsBySong = signal<Record<string, ChartMeta[]>>({});
  query = '';

  filtered = computed(() => {
    const q = this.query.toLowerCase().trim();
    if (!q) return this.songs();
    return this.songs().filter(
      (s) => s.title.toLowerCase().includes(q) || (s.artist ?? '').toLowerCase().includes(q),
    );
  });

  totalCharts = computed(() =>
    Object.values(this.chartsBySong()).reduce((n, cs) => n + cs.length, 0),
  );

  ngOnInit() {
    this.api.listSongs().subscribe((songs) => {
      this.songs.set(songs);
      for (const s of songs) {
        this.api.listChartsForSong(s.id).subscribe((charts) => {
          this.chartsBySong.set({ ...this.chartsBySong(), [s.id]: charts });
        });
      }
    });
  }

  sortedCharts(songId: string): ChartMeta[] {
    const charts = this.chartsBySong()[songId] ?? [];
    return [...charts].sort(
      (a, b) => (DIFF_ORDER[a.difficulty] ?? 99) - (DIFF_ORDER[b.difficulty] ?? 99),
    );
  }

  diffClass(diff: string): string {
    return DIFF_CLASS[diff] ?? '';
  }

  initials(title: string): string {
    const parts = title.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p.charAt(0).toUpperCase()).join('') || '?';
  }

  formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  /** Deterministic gradient per song title so each album art looks distinct but stable. */
  artGradient(title: string): string {
    let hash = 0;
    for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
    const h1 = hash % 360;
    const h2 = (h1 + 40 + (hash >> 8) % 60) % 360;
    return `linear-gradient(135deg, hsl(${h1} 55% 45%), hsl(${h2} 65% 35%))`;
  }
}
