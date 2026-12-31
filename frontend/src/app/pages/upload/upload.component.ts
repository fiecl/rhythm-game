import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-upload',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="wrap">
      <h2>Upload a song</h2>
      <p class="sub">
        <b>Normal</b>, <b>Hard</b>, <b>Expert</b>, and <b>Master</b> charts are generated automatically.
      </p>

      <div
        class="drop"
        [class.dragover]="dragging()"
        [class.has-file]="!!file"
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
        (click)="fileInput.click()"
      >
        <input #fileInput type="file" accept=".mp3,.wav,.ogg,.flac" (change)="onFileChange($event)" hidden />
        @if (!file) {
          <svg viewBox="0 0 24 24" fill="none" width="40" height="40">
            <path d="M9 18V6l12-2v12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="6" cy="18" r="3" stroke="currentColor" stroke-width="1.5"/>
            <circle cx="18" cy="16" r="3" stroke="currentColor" stroke-width="1.5"/>
          </svg>
          <p class="drop-main">Drop an audio file here</p>
          <p class="drop-sub">or click to browse · MP3, WAV, OGG, FLAC</p>
        } @else {
          <div class="file-pill">
            <svg viewBox="0 0 24 24" fill="none" width="18" height="18"><path d="M9 18V6l12-2v12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            <div>
              <div class="fname">{{ file.name }}</div>
              <div class="fsize">{{ formatSize(file.size) }}</div>
            </div>
            <button class="danger" type="button" (click)="clearFile($event)">Remove</button>
          </div>
        }
      </div>

      <div class="form">
        <div class="row">
          <label>
            <span>Title</span>
            <input [(ngModel)]="title" placeholder="Song title" />
          </label>
          <label>
            <span>Artist (optional)</span>
            <input [(ngModel)]="artist" placeholder="Artist name" />
          </label>
        </div>
        <div class="row">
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
              <option [ngValue]="4">4 lanes · D F J K</option>
              <option [ngValue]="5">5 lanes · D F Space J K</option>
              <option [ngValue]="6">6 lanes · S D F J K L</option>
            </select>
          </label>
        </div>
        <button class="primary submit" (click)="submit()" [disabled]="busy()">
          @if (busy()) { <span class="spinner"></span> }
          {{ busy() ? 'Working...' : 'Upload & generate charts' }}
        </button>
        @if (status()) { <div class="status">{{ status() }}</div> }
      </div>
    </div>
  `,
  styles: [`
    .wrap { max-width: 640px; margin: 0 auto; }
    .sub { color: var(--muted); margin-top: -4px; }
    .sub b { color: var(--accent); }

    .drop {
      margin: 24px 0;
      border: 2px dashed var(--border-strong);
      border-radius: var(--radius-lg);
      padding: 36px 20px;
      text-align: center;
      cursor: pointer;
      transition: all var(--transition);
      background: var(--bg-elev);
      color: var(--muted);
    }
    .drop:hover { border-color: var(--accent); color: var(--text); }
    .drop.dragover { border-color: var(--accent); background: rgba(57,197,187,0.08); color: var(--text); }
    .drop.has-file { padding: 20px; cursor: default; }
    .drop-main { color: var(--text); font-size: 16px; font-weight: 600; margin: 12px 0 4px; }
    .drop-sub { font-size: 13px; margin: 0; color: var(--muted); }

    .file-pill {
      display: flex;
      align-items: center;
      gap: 14px;
      text-align: left;
    }
    .file-pill > div { flex: 1; min-width: 0; }
    .fname {
      font-weight: 600;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .fsize { color: var(--muted); font-size: 12px; }

    .form { display: flex; flex-direction: column; gap: 16px; }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    @media (max-width: 580px) { .row { grid-template-columns: 1fr; } }
    label {
      display: flex;
      flex-direction: column;
      gap: 6px;
      color: var(--muted);
      font-size: 13px;
      font-weight: 500;
    }

    .submit { padding: 12px 20px; font-size: 15px; justify-content: center; }
    .spinner {
      width: 14px; height: 14px;
      border: 2px solid rgba(6,26,25,0.3);
      border-top-color: #061a19;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .status {
      padding: 12px 16px;
      background: rgba(57,197,187,0.08);
      border: 1px solid rgba(57,197,187,0.25);
      border-radius: var(--radius-sm);
      color: var(--accent);
      font-size: 14px;
    }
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
  dragging = signal(false);

  onFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    if (f) this.setFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    if (!/\.(mp3|wav|ogg|flac)$/i.test(f.name)) {
      this.status.set('Unsupported file format.');
      return;
    }
    this.setFile(f);
  }

  clearFile(ev: Event) {
    ev.stopPropagation();
    this.file = null;
    this.status.set('');
  }

  private setFile(f: File) {
    this.file = f;
    if (!this.title) {
      // Auto-fill title from filename (strip extension)
      this.title = f.name.replace(/\.[^.]+$/, '');
    }
    this.status.set('');
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  private readonly difficulties = ['normal', 'hard', 'expert', 'master'] as const;

  submit() {
    if (!this.title || !this.file) {
      this.status.set('Title and file required.');
      return;
    }
    this.busy.set(true);
    this.status.set('Uploading...');
    this.api.uploadSong(this.title, this.artist || null, this.file).subscribe({
      next: (song) => this.generateInSequence(song.id, 0),
      error: (err) => {
        this.status.set('Upload failed: ' + err.message);
        this.busy.set(false);
      },
    });
  }

  private generateInSequence(songId: string, i: number) {
    if (i >= this.difficulties.length) {
      this.status.set('Done! Jumping to song select.');
      this.busy.set(false);
      this.router.navigate(['/songs']);
      return;
    }
    const diff = this.difficulties[i];
    this.status.set(`Analyzing audio (${this.lanes}L ${diff})...`);
    this.api.generateChart(songId, diff, this.style, this.lanes).subscribe({
      next: () => this.generateInSequence(songId, i + 1),
      error: (err) => {
        this.status.set(`${diff} chart generation failed: ` + err.message);
        this.busy.set(false);
      },
    });
  }
}
