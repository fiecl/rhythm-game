import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-upload',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h2>Upload a song</h2>
    <p class="hint">
      Both <b>Normal</b> and <b>Hard</b> charts are generated automatically.
    </p>
    <div class="form">
      <label>
        <span>Title</span>
        <input [(ngModel)]="title" placeholder="Song title" />
      </label>
      <label>
        <span>Artist (optional)</span>
        <input [(ngModel)]="artist" placeholder="Artist name" />
      </label>
      <label>
        <span>Audio file</span>
        <input type="file" accept=".mp3,.wav,.ogg,.flac" (change)="onFile($event)" />
      </label>
      <label>
        <span>Note style</span>
        <select [(ngModel)]="style">
          <option value="hybrid">Hybrid (taps + long notes)</option>
          <option value="taps_only">Taps only (no long notes)</option>
        </select>
      </label>
      <label>
        <span>Lanes</span>
        <select [(ngModel)]="lanes">
          <option [ngValue]="4">4 lanes (D F J K)</option>
          <option [ngValue]="5">5 lanes (D F Space J K)</option>
          <option [ngValue]="6">6 lanes (S D F J K L)</option>
        </select>
      </label>
      <button class="primary" (click)="submit()" [disabled]="busy()">
        {{ busy() ? 'Working...' : 'Upload & generate charts' }}
      </button>
      @if (status()) { <p class="status">{{ status() }}</p> }
    </div>
  `,
  styles: [`
    .form { display: flex; flex-direction: column; gap: 16px; max-width: 480px; }
    .hint { color: var(--muted); margin-top: -8px; }
    .hint b { color: var(--accent); }
    label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font-size: 14px; }
    input, select {
      background: var(--panel);
      color: var(--text);
      border: 1px solid #2a2f40;
      border-radius: 6px;
      padding: 10px;
    }
    .status { color: var(--accent); margin-top: 8px; }
  `],
})
export class UploadComponent {
  private api = inject(ApiService);
  private router = inject(Router);

  title = '';
  artist = '';
  style: 'hybrid' | 'taps_only' = 'hybrid';
  lanes: 4 | 5 | 6 = 4;
  file: File | null = null;
  busy = signal(false);
  status = signal('');

  onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.file = input.files?.[0] ?? null;
  }

  submit() {
    if (!this.title || !this.file) {
      this.status.set('Title and file required.');
      return;
    }
    this.busy.set(true);
    this.status.set('Uploading...');
    this.api.uploadSong(this.title, this.artist || null, this.file).subscribe({
      next: (song) => {
        this.status.set(`Analyzing audio (${this.lanes}L normal)...`);
        this.api.generateChart(song.id, 'normal', this.style, this.lanes).subscribe({
          next: () => {
            this.status.set(`Analyzing audio (${this.lanes}L hard)...`);
            this.api.generateChart(song.id, 'hard', this.style, this.lanes).subscribe({
              next: () => {
                this.status.set('Done! Jumping to song select.');
                this.busy.set(false);
                this.router.navigate(['/songs']);
              },
              error: (err) => {
                this.status.set('Hard chart generation failed: ' + err.message);
                this.busy.set(false);
              },
            });
          },
          error: (err) => {
            this.status.set('Normal chart generation failed: ' + err.message);
            this.busy.set(false);
          },
        });
      },
      error: (err) => {
        this.status.set('Upload failed: ' + err.message);
        this.busy.set(false);
      },
    });
  }
}
