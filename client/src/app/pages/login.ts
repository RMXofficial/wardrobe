import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorText } from '../api';

@Component({
  selector: 'login-page',
  imports: [FormsModule],
  template: `
    <div class="wrap">
      <div class="brand">
        <img src="icons/icon-192x192.png" alt="" width="72" height="72" />
        <h1>Wardrobe</h1>
        <p class="muted">Your closet, organised. Outfits for today's weather, and smarter shopping.</p>
      </div>

      <div class="seg">
        <button type="button" [class.on]="mode() === 'login'" (click)="switch('login')">Sign in</button>
        <button type="button" [class.on]="mode() === 'register'" (click)="switch('register')">Create account</button>
      </div>

      <form class="card stack" (submit)="$event.preventDefault(); submit()">
        @if (mode() === 'register') {
          <label class="field">Name <input name="name" [(ngModel)]="name" autocomplete="given-name" placeholder="What should we call you?" /></label>
        }
        <label class="field">Email
          <input name="email" type="email" [(ngModel)]="email" autocomplete="email" inputmode="email" autocapitalize="off" required />
        </label>
        <label class="field">Password
          <input name="password" type="password" [(ngModel)]="password" required minlength="8"
            [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
            [placeholder]="mode() === 'register' ? 'At least 8 characters' : ''" />
        </label>
        @if (error()) { <div class="banner error">{{ error() }}</div> }
        <button class="btn block accent" [disabled]="busy() || !email || password.length < (mode() === 'register' ? 8 : 1)">
          @if (busy()) { <span class="spinner"></span> }
          {{ mode() === 'login' ? 'Sign in' : 'Create my wardrobe' }}
        </button>
      </form>
      <p class="muted small note">Your clothes and photos are private to your account.</p>
    </div>
  `,
  styles: `
    .wrap { max-width: 420px; margin: 0 auto; padding: calc(env(safe-area-inset-top, 0px) + 48px) 16px 32px; }
    .brand { text-align: center; margin-bottom: 24px; display: grid; justify-items: center; gap: 8px; }
    .brand img { border-radius: 18px; box-shadow: var(--shadow); }
    .brand h1 { font-size: 34px; }
    .brand p { margin: 0; max-width: 300px; }
    .seg { display: grid; grid-template-columns: 1fr 1fr; background: var(--surface-2); border-radius: 999px; padding: 4px; margin-bottom: 12px; }
    .seg button { border: 0; background: none; font: 600 14px Inter, sans-serif; color: var(--ink-2); min-height: 40px; border-radius: 999px; cursor: pointer; }
    .seg button.on { background: var(--surface); color: var(--ink); box-shadow: var(--shadow); }
    .note { text-align: center; margin-top: 16px; }
  `,
})
export class LoginPage {
  private api = inject(Api);
  private router = inject(Router);
  mode = signal<'login' | 'register'>('login');
  busy = signal(false);
  error = signal('');
  name = '';
  email = '';
  password = '';

  switch(m: 'login' | 'register') {
    this.mode.set(m);
    this.error.set('');
  }

  async submit() {
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.mode() === 'login') await this.api.login(this.email, this.password);
      else await this.api.register(this.name, this.email, this.password);
      this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.busy.set(false);
    }
  }
}
