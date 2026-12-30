import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <nav class="top-nav">
      <a routerLink="/" class="brand">Rhythm</a>
      <div class="links">
        <a routerLink="/songs">Songs</a>
        <a routerLink="/upload">Upload</a>
      </div>
    </nav>
    <main>
      <router-outlet />
    </main>
  `,
  styles: [`
    .top-nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 32px;
      background: var(--panel);
      border-bottom: 1px solid #202435;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 1px;
      color: var(--accent);
    }
    .links a { margin-left: 20px; color: var(--text); }
    main { padding: 32px; max-width: 1100px; margin: 0 auto; }
  `],
})
export class AppComponent {}
