import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, errorText, Item, OCCASION_ICON, OCCASIONS, TripPlan } from '../api';
import { AiNote } from '../ui/ai-note';
import { Toast } from '../ui/toast';

@Component({
  selector: 'trip-page',
  imports: [FormsModule, RouterLink, AiNote],
  template: `
    <div class="page">
      <header class="page-head">
        <a class="btn ghost icon" routerLink="/more" aria-label="Back">←</a>
        <div class="spacer"><h1>Trip packer</h1><p>A small capsule that covers every day</p></div>
      </header>

      <div class="card stack">
        <label class="field">Where to? <input [(ngModel)]="destination" placeholder="e.g. Barcelona" /></label>
        <label class="field">Days: {{ days }} <input type="range" min="1" max="14" [(ngModel)]="days" /></label>
        <div class="field">Occasions
          <div class="row wrap">
            @for (o of occasions; track o) {
              <button class="chip" [class.on]="picked().includes(o)" (click)="toggle(o)">{{ icon[o] }} {{ o }}</button>
            }
          </div>
        </div>
        <button class="btn block accent" (click)="plan()" [disabled]="loading()">
          @if (loading()) { <span class="spinner"></span> Packing… } @else { 🧳 Plan my suitcase }
        </button>
      </div>

      @if (result(); as r) {
        <section class="section stack">
          <div class="row"><h2>{{ r.destination || 'Your trip' }}</h2><span class="spacer"></span><ai-note [source]="r.source" [warning]="r.warning" /></div>
          @if (r.weather) { <p class="muted small">Forecast {{ round(r.weather.tmin) }}° – {{ round(r.weather.tmax) }}°, up to {{ r.weather.rain_chance }}% rain</p> }
          <p>{{ r.summary }}</p>

          <div class="card stack">
            <div class="row"><h3>Pack list · {{ r.item_ids.length }}</h3><span class="spacer"></span><span class="small muted">tap to tick off</span></div>
            <div class="grid">
              @for (it of itemsFor(r.item_ids); track it.id) {
                <button class="thumb pack" [class.done]="packed().has(it.id)" (click)="togglePacked(it.id)">
                  <img [src]="api.img(it.thumb)" [alt]="it.name" />
                  @if (packed().has(it.id)) { <span class="tick">✓</span> }
                </button>
              }
            </div>
            @if (r.extras.length) { <p class="small"><strong>Also bring:</strong> {{ r.extras.join(', ') }}</p> }
          </div>

          @for (d of r.days; track $index) {
            <div class="card stack day">
              <h3>{{ d.label }}</h3>
              <div class="strip">@for (it of itemsFor(d.item_ids); track it.id) { <img [src]="api.img(it.thumb)" [alt]="it.name" /> }</div>
            </div>
          }
          @if (r.tips.length) { <ul class="small muted">@for (t of r.tips; track $index) { <li>{{ t }}</li> }</ul> }
        </section>
      }
    </div>
  `,
  styles: `
    .pack { border: 0; padding: 0; cursor: pointer; }
    .pack.done img { opacity: .35; }
    .tick { position: absolute; inset: 0; display: grid; place-items: center; font-size: 32px; color: var(--good); font-weight: 700; }
    .strip { display: flex; gap: 6px; overflow-x: auto; }
    .strip img { width: 64px; height: 84px; object-fit: cover; border-radius: 10px; flex: none; }
    .day { gap: 8px; padding: 12px 14px; }
    input[type=range] { padding: 0 !important; border: 0 !important; accent-color: var(--accent); }
  `,
})
export class TripPage {
  api = inject(Api);
  toast = inject(Toast);
  occasions = OCCASIONS;
  icon = OCCASION_ICON;
  destination = '';
  days = 4;
  picked = signal<string[]>(['casual']);
  loading = signal(false);
  result = signal<TripPlan | null>(null);
  packed = signal(new Set<number>());
  round = Math.round;

  toggle(o: string) {
    this.picked.update((l) => (l.includes(o) ? (l.length > 1 ? l.filter((x) => x !== o) : l) : [...l, o]));
  }

  togglePacked(id: number) {
    this.packed.update((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  itemsFor(ids: number[]): Item[] {
    const m = this.api.byId();
    return ids.map((id) => m.get(id)).filter((i): i is Item => !!i);
  }

  async plan() {
    this.loading.set(true);
    this.packed.set(new Set());
    try { this.result.set(await this.api.planTrip({ days: Number(this.days), destination: this.destination, occasions: this.picked() })); }
    catch (e) { this.toast.show(errorText(e)); }
    finally { this.loading.set(false); }
  }
}
