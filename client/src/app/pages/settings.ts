import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, City, errorText, Profile } from '../api';
import { CitySearch } from '../ui/city-search';
import { Toast } from '../ui/toast';

@Component({
  selector: 'settings-page',
  imports: [FormsModule, RouterLink, CitySearch],
  template: `
    <div class="page">
      <header class="page-head">
        <a class="btn ghost icon" routerLink="/more" aria-label="Back">←</a>
        <div class="spacer"><h1>Settings</h1></div>
      </header>

      <section class="card stack">
        <h2>AI stylist</h2>
        @if (api.health(); as h) {
          @if (h.ai.ai) {
            <p><span class="badge good">On</span> Using <strong>{{ h.ai.provider }}</strong>{{ h.ai.model ? ' · ' + h.ai.model : '' }}</p>
          } @else {
            <p><span class="badge warn">Smart rules</span> No AI key yet. Outfits and advice come from built-in colour, season and formality rules.</p>
            <p class="small muted">To turn on AI, set <code>AI_PROVIDER=llama</code> (or an Anthropic key) in <code>server/.env</code> and restart the server.</p>
          }
        }
      </section>

      <section class="card stack section">
        <h2>About you</h2>
        <p class="muted small">Helps the stylist tailor suggestions.</p>
        <label class="field">I mostly wear
          <select [(ngModel)]="p.gender"><option value="">Anything</option><option>menswear</option><option>womenswear</option><option>unisex</option></select>
        </label>
        <label class="field">My style <input [(ngModel)]="p.style" placeholder="e.g. minimal, smart casual, streetwear" /></label>
        <label class="field">Shopping budget <input [(ngModel)]="p.budget" placeholder="e.g. mid-range, under €80 per piece" /></label>
        <label class="field">Anything else <textarea [(ngModel)]="p.notes" placeholder="Dress code at work, colours you love or avoid…"></textarea></label>
        <label class="field">Currency symbol <input [(ngModel)]="p.currency" placeholder="€" maxlength="3" /></label>
      </section>

      <section class="card stack section">
        <h2>Weather location</h2>
        @if (p.lat != null) { <p class="small">Current: <strong>{{ p.city || 'Current location' }}</strong></p> }
        <city-search placeholder="Search a city, e.g. Skopje" (picked)="pickCity($event)" (gpsFailed)="toast.show('Location is blocked — search for your city instead')" />
      </section>

      <section class="card stack section">
        <h2>Habits</h2>
        <label class="row"><input type="checkbox" [(ngModel)]="p.autoLaundry" /> Send clothes to laundry after wearing them</label>
      </section>

      <button class="btn block accent section" (click)="save()">Save settings</button>

      <section class="card stack section">
        <h2>Account</h2>
        <p class="muted small">Signed in as <strong>{{ api.user()?.email }}</strong></p>
        <details>
          <summary class="small">Change password</summary>
          <div class="stack pw">
            <input type="password" [(ngModel)]="currentPw" placeholder="Current password" autocomplete="current-password" />
            <input type="password" [(ngModel)]="newPw" placeholder="New password (8+ characters)" autocomplete="new-password" />
            <button class="btn ghost" [disabled]="newPw.length < 8 || !currentPw" (click)="changePassword()">Update password</button>
          </div>
        </details>
        <button class="btn danger" (click)="logout()">Sign out</button>
      </section>
    </div>
  `,
  styles: `.pw { margin-top: 10px; } summary { cursor: pointer; color: var(--ink-2); }
    code { background: var(--surface-2); padding: 1px 5px; border-radius: 4px; font-size: 13px; }
    input[type=checkbox] { width: 20px; height: 20px; accent-color: var(--accent); }`,
})
export class SettingsPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  router = inject(Router);
  p: Profile = {};
  currentPw = '';
  newPw = '';
  loaded = signal(false);

  async ngOnInit() {
    this.p = await this.api.profile();
    this.loaded.set(true);
  }

  async pickCity(c: City) {
    Object.assign(this.p, { lat: c.lat, lon: c.lon, city: c.label });
    await this.save();
  }

  async changePassword() {
    try {
      await this.api.changePassword(this.currentPw, this.newPw);
      this.currentPw = this.newPw = '';
      this.toast.show('Password updated');
    } catch (e) {
      this.toast.show(errorText(e));
    }
  }

  async logout() {
    await this.api.logout();
    this.router.navigateByUrl('/login');
  }

  async save() {
    this.p = await this.api.saveProfile(this.p);
    this.toast.show('Saved');
  }
}
