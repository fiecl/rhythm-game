import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';

const TOKEN_KEY = 'rhythm.token';
const USER_KEY = 'rhythm.user';
const API_BASE = 'http://localhost:8003';

export interface User {
  id: string;
  username: string;
  created_at: string;
}

interface TokenResponse {
  token: string;
  user: User;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  currentUser = signal<User | null>(this.loadUser());

  token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  isLoggedIn(): boolean {
    return !!this.token() && !!this.currentUser();
  }

  register(username: string, password: string) {
    return this.http
      .post<TokenResponse>(`${API_BASE}/auth/register`, { username, password })
      .pipe(tap((res) => this.store(res)));
  }

  login(username: string, password: string) {
    return this.http
      .post<TokenResponse>(`${API_BASE}/auth/login`, { username, password })
      .pipe(tap((res) => this.store(res)));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUser.set(null);
  }

  private store(res: TokenResponse): void {
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.currentUser.set(res.user);
  }

  private loadUser(): User | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  }
}
