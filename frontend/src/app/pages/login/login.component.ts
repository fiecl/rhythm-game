import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="box">
      <h2>Log in</h2>
      <form (submit)="submit($event)">
        <label>
          <span>Username</span>
          <input [(ngModel)]="username" name="username" autocomplete="username" required />
        </label>
        <label>
          <span>Password</span>
          <input type="password" [(ngModel)]="password" name="password" autocomplete="current-password" required />
        </label>
        <button type="submit" class="primary" [disabled]="busy()">
          {{ busy() ? 'Logging in...' : 'Log in' }}
        </button>
        @if (error()) { <p class="error">{{ error() }}</p> }
      </form>
      <p class="alt">No account? <a routerLink="/register">Register</a></p>
    </div>
  `,
  styles: [`
    .box { max-width: 380px; margin: 60px auto; background: var(--panel); padding: 28px; border-radius: 12px; border: 1px solid #202435; }
    h2 { margin: 0 0 20px; color: var(--accent); }
    form { display: flex; flex-direction: column; gap: 14px; }
    label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font-size: 14px; }
    input { background: #0b0d12; color: var(--text); border: 1px solid #2a2f40; border-radius: 6px; padding: 10px; }
    .error { color: #ff5c7c; margin-top: 8px; }
    .alt { color: var(--muted); font-size: 14px; margin-top: 20px; text-align: center; }
  `],
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  busy = signal(false);
  error = signal('');

  submit(ev: Event) {
    ev.preventDefault();
    if (!this.username || !this.password) return;
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => {
        this.busy.set(false);
        this.router.navigate(['/songs']);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.detail ?? 'Login failed');
      },
    });
  }
}
