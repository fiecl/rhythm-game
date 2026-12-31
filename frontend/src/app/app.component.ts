import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav class="top-nav">
      <a routerLink="/" class="brand">
        <svg viewBox="0 0 24 24" fill="none" width="22" height="22" aria-hidden="true">
          <path d="M9 18V6l12-2v12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="6" cy="18" r="3" stroke="currentColor" stroke-width="2"/>
          <circle cx="18" cy="16" r="3" stroke="currentColor" stroke-width="2"/>
        </svg>
        <span>RHYTHM</span>
      </a>
      <div class="links">
        @if (auth.currentUser(); as u) {
          <a routerLink="/songs" routerLinkActive="active">Songs</a>
          <a routerLink="/upload" routerLinkActive="active">Upload</a>
          <a routerLink="/profile" routerLinkActive="active" class="user">
            <span class="avatar">{{ u.username.charAt(0).toUpperCase() }}</span>
            <span>{{ u.username }}</span>
          </a>
          <button class="ghost" (click)="logout()">Log out</button>
        } @else {
          <a routerLink="/login" routerLinkActive="active">Log in</a>
          <a routerLink="/register" routerLinkActive="active">Register</a>
        }
      </div>
    </nav>
    <main class="fade-in">
      <router-outlet />
    </main>
  `,
  styles: [`
    .top-nav {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 32px;
      background: rgba(15, 17, 25, 0.72);
      backdrop-filter: blur(14px) saturate(140%);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 3px;
      color: var(--accent);
    }
    .brand svg { color: var(--accent); }
    .brand:hover { color: var(--accent-2); }
    .brand:hover svg { color: var(--accent-2); }
    .links { display: flex; align-items: center; gap: 4px; }
    .links a {
      color: var(--muted);
      padding: 8px 14px;
      border-radius: var(--radius-sm);
      font-weight: 500;
      position: relative;
      transition: color var(--transition), background var(--transition);
    }
    .links a:hover { color: var(--text); background: rgba(255,255,255,0.03); }
    .links a.active { color: var(--text); background: rgba(57,197,187,0.08); }
    .links a.active::after {
      content: '';
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: 2px;
      height: 2px;
      border-radius: 2px;
      background: var(--gradient-brand);
    }
    .user {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-left: 6px;
    }
    .avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: var(--gradient-brand);
      color: var(--bg);
      font-size: 12px;
      font-weight: 800;
    }
    main {
      padding: 36px 32px;
      max-width: 1100px;
      margin: 0 auto;
    }
    @media (max-width: 720px) {
      .top-nav { padding: 12px 16px; }
      main { padding: 24px 16px; }
      .links { gap: 2px; }
      .links a { padding: 6px 10px; font-size: 14px; }
    }
  `],
})
export class AppComponent {
  auth = inject(AuthService);
  private router = inject(Router);

  logout() {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
