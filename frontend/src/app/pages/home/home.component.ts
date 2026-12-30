import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="hero">
      <h1>Rhythm</h1>
      <p class="tag">Drop an MP3. Hit the beats. Beat your best.</p>
      <div class="cta">
        <a routerLink="/upload"><button class="primary">Upload a song</button></a>
        <a routerLink="/songs"><button>Browse songs</button></a>
      </div>
    </section>
    <section class="info">
      <h2>How it works</h2>
      <ol>
        <li>Upload an MP3 (or WAV / OGG / FLAC).</li>
        <li>Pick a difficulty — the backend analyzes the audio and generates a chart.</li>
        <li>Press <b>D F J K</b> to hit tap notes in the 4 lanes. Hold for long notes.</li>
      </ol>
    </section>
  `,
  styles: [`
    .hero { text-align: center; padding: 60px 0; }
    .hero h1 {
      font-size: 72px;
      margin: 0;
      letter-spacing: 8px;
      background: linear-gradient(90deg, var(--accent), var(--accent-2));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .tag { color: var(--muted); font-size: 18px; margin-top: 12px; }
    .cta { margin-top: 32px; display: flex; gap: 12px; justify-content: center; }
    .info { max-width: 620px; margin: 40px auto; color: var(--muted); }
    .info h2 { color: var(--text); }
    .info ol { line-height: 1.8; }
    .info b { color: var(--accent); }
  `],
})
export class HomeComponent {}
