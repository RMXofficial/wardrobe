import { Component, inject, input, output, signal } from '@angular/core';
import { Api, City } from '../api';

/** Type a city name, pick one of the matches. Optionally offers GPS as a shortcut. */
@Component({
  selector: 'city-search',
  template: `
    <div class="box">
      <input type="search" [placeholder]="placeholder()" [value]="query()" (input)="onInput($event)"
        autocomplete="off" autocapitalize="words" enterkeyhint="search" aria-label="Search for a city" />
      @if (loading()) { <span class="spinner"></span> }
    </div>
    @if (results().length) {
      <ul class="results" role="listbox">
        @for (c of results(); track c.lat + ',' + c.lon) {
          <li><button type="button" (click)="choose(c)"><strong>{{ c.name }}</strong><span class="muted small">{{ c.region }}</span></button></li>
        }
      </ul>
    } @else if (searched() && !loading() && query().trim().length >= 2) {
      <p class="muted small none">No city found for “{{ query() }}”.</p>
    }
    @if (allowGps()) {
      <button type="button" class="gps small" (click)="gps()">📍 Use my current location instead</button>
    }
  `,
  styles: `
    :host { display: grid; gap: 8px; }
    .box { position: relative; }
    .box .spinner { position: absolute; right: 12px; top: 50%; margin-top: -9px; color: var(--ink-3); }
    .results { list-style: none; margin: 0; padding: 4px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
    .results button {
      width: 100%; display: grid; text-align: left; gap: 1px; padding: 10px 12px; min-height: 44px;
      border: 0; border-radius: 8px; background: none; color: var(--ink); font: inherit; cursor: pointer;
    }
    .results button:hover, .results button:focus-visible { background: var(--surface-2); }
    .none { margin: 0; }
    .gps { justify-self: start; border: 0; background: none; color: var(--accent); font-weight: 600; cursor: pointer; padding: 4px 0; }
  `,
})
export class CitySearch {
  private api = inject(Api);
  placeholder = input('Search your city…');
  allowGps = input(true);
  picked = output<City>();
  gpsFailed = output<void>();

  query = signal('');
  results = signal<City[]>([]);
  loading = signal(false);
  searched = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;

  onInput(ev: Event) {
    const q = (ev.target as HTMLInputElement).value;
    this.query.set(q);
    clearTimeout(this.timer);
    if (q.trim().length < 2) { this.results.set([]); this.searched.set(false); return; }
    this.timer = setTimeout(() => this.search(q), 300);
  }

  private async search(q: string) {
    const seq = ++this.seq;
    this.loading.set(true);
    try {
      const found = await this.api.searchCities(q);
      if (seq === this.seq) { this.results.set(found); this.searched.set(true); } // ignore stale responses
    } finally {
      if (seq === this.seq) this.loading.set(false);
    }
  }

  choose(c: City) {
    this.results.set([]);
    this.query.set('');
    this.searched.set(false);
    this.picked.emit(c);
  }

  gps() {
    if (!navigator.geolocation) return this.gpsFailed.emit();
    navigator.geolocation.getCurrentPosition(
      (pos) => this.picked.emit({
        lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), name: 'Current location', region: '', label: '',
      }),
      () => this.gpsFailed.emit(),
      { timeout: 10_000 },
    );
  }
}
