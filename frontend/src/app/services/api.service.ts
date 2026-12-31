import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Chart, ChartMeta, Song } from '../models/chart.model';

const API_BASE = 'http://localhost:8003';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  listSongs(): Observable<Song[]> {
    return this.http.get<Song[]>(`${API_BASE}/songs`);
  }

  uploadSong(title: string, artist: string | null, file: File): Observable<Song> {
    const form = new FormData();
    form.append('title', title);
    if (artist) form.append('artist', artist);
    form.append('file', file);
    return this.http.post<Song>(`${API_BASE}/songs`, form);
  }

  generateChart(
    songId: string,
    difficulty: 'easy' | 'normal' | 'hard' | 'expert' | 'master',
    style: 'hybrid' | 'taps_only' = 'hybrid',
    lanes: 4 | 5 | 6 = 4,
  ): Observable<ChartMeta> {
    return this.http.post<ChartMeta>(
      `${API_BASE}/charts/generate?song_id=${songId}&difficulty=${difficulty}&style=${style}&lanes=${lanes}`,
      {},
    );
  }

  listChartsForSong(songId: string): Observable<ChartMeta[]> {
    return this.http.get<ChartMeta[]>(`${API_BASE}/charts/by-song/${songId}`);
  }

  getChart(chartId: string): Observable<Chart> {
    return this.http.get<Chart>(`${API_BASE}/charts/${chartId}/data`);
  }

  chartAudioUrl(chartId: string): string {
    return `${API_BASE}/charts/${chartId}/audio`;
  }

  /** Fetch the raw audio bytes for a chart. Uses HttpClient so the
   *  auth interceptor adds the Bearer token automatically. */
  getChartAudio(chartId: string): Observable<ArrayBuffer> {
    return this.http.get(`${API_BASE}/charts/${chartId}/audio`, {
      responseType: 'arraybuffer',
    });
  }

  submitScore(payload: {
    chart_id: string;
    score: number;
    max_combo: number;
    perfect: number;
    good: number;
    miss: number;
  }) {
    return this.http.post(`${API_BASE}/scores`, payload);
  }
}
