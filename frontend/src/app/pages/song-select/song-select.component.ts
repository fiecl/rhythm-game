import { Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ChartMeta, Song } from '../../models/chart.model';

@Component({
  selector: 'app-song-select',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  template: `
    <h2>Songs</h2>
    @if (songs().length === 0) {
      <p>No songs yet. <a routerLink="/upload">Upload one.</a></p>
    }
    <div class="list">
      @for (song of songs(); track song.id) {
        <div class="song">
          <div class="meta">
            <div class="title">{{ song.title }}</div>
            <div class="sub">
              {{ song.artist || 'Unknown artist' }}
              @if (song.bpm) { · {{ song.bpm | number: '1.0-1' }} BPM }
              @if (song.duration_s) { · {{ song.duration_s | number: '1.0-0' }}s }
            </div>
          </div>
          <div class="charts">
            @for (chart of chartsBySong()[song.id]; track chart.id) {
              <a [routerLink]="['/play', chart.id]">
                <button>{{ chart.lanes }}L · {{ chart.difficulty }} · {{ chart.style === 'taps_only' ? 'taps' : 'hybrid' }} · {{ chart.note_count }} notes</button>
              </a>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .list { display: flex; flex-direction: column; gap: 12px; }
    .song {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--panel);
      border: 1px solid #202435;
      border-radius: 10px;
      padding: 16px 20px;
    }
    .title { font-weight: 600; font-size: 18px; }
    .sub { color: var(--muted); font-size: 13px; margin-top: 2px; }
    .charts { display: flex; gap: 8px; }
  `],
})
export class SongSelectComponent implements OnInit {
  private api = inject(ApiService);
  songs = signal<Song[]>([]);
  chartsBySong = signal<Record<string, ChartMeta[]>>({});

  ngOnInit() {
    this.api.listSongs().subscribe((songs) => {
      this.songs.set(songs);
      for (const s of songs) {
        this.api.listChartsForSong(s.id).subscribe((charts) => {
          const current = this.chartsBySong();
          this.chartsBySong.set({ ...current, [s.id]: charts });
        });
      }
    });
  }
}
