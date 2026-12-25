import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, City, errorText, OCCASION_ICON, OCCASIONS, Suggestion, Weather, AiMeta } from '../api';
import { CitySearch } from '../ui/city-search';
import { OutfitCard } from '../ui/outfit-card';
import { AiNote } from '../ui/ai-note';
import { Toast } from '../ui/toast';

@Component({
  selector: 'today-page',
  imports: [OutfitCard, AiNote, RouterLink, CitySearch],
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <p class="muted small">{{ dateLabel }}</p>
          <h1>{{ greeting }}</h1>
        </div>
      </header>

      @if (weather() && !pickingCity()) {
        @let w = weather()!;
        <div class="card weather">
          <div class="temp">{{ round(w.temp) }}°</div>
          <div>
            <strong>{{ w.description || 'Today' }}</strong>
            <div class="muted small">{{ round(w.tmin) }}° – {{ round(w.tmax) }}° · {{ w.rain_chance }}% rain</div>
            <button class="city small" (click)="pickingCity.set(true)">📍 {{ city() || 'Your location' }} · change</button>
          </div>
          <span class="spacer"></span>
          <span class="hint small">{{ weatherHint(w) }}</span>
        </div>
      } @else if (needsLocation() || pickingCity()) {
        <div class="card stack locate">
          <div class="row">
            <strong>📍 {{ pickingCity() ? 'Change city' : 'Where are you today?' }}</strong>
            <span class="spacer"></span>
            @if (pickingCity()) { <button class="btn sm ghost" (click)="pickingCity.set(false)">Cancel</button> }
          </div>
          @if (!pickingCity()) { <p class="muted small">Pick your city and outfits will match the weather.</p> }
          <city-search (picked)="setCity($event)" (gpsFailed)="toast.show('Location is blocked — search for your city instead')" />
        </div>
      }

      @if (api.itemsLoaded() && api.items().length < 3) {
        <div class="card empty">
          <div class="big">🧺</div>
          <h2>Let's fill your closet</h2>
          <p>Snap photos of your clothes. You can pick many at once from your gallery.</p>
          <a class="btn accent" routerLink="/closet">Add clothes</a>
        </div>
      } @else {
        <section class="section">
          <h2>What's the plan today?</h2>
          <div class="chips">
            @for (o of occasions; track o) {
              <button class="chip" [class.on]="occasion() === o" (click)="occasion.set(o)">{{ icon[o] }} {{ o }}</button>
            }
          </div>
          <button class="btn block accent" (click)="generate()" [disabled]="loading()">
            @if (loading()) { <span class="spinner"></span> Styling… } @else { ✨ Suggest my outfit }
          </button>
        </section>

        @if (error()) { <div class="banner error section">{{ error() }}</div> }

        @if (result(); as r) {
          <section class="section stack">
            <div class="row"><h2>Today's picks</h2><span class="spacer"></span><ai-note [source]="r.source" [warning]="r.warning" /></div>
            @for (o of r.outfits; track $index) {
              <outfit-card [outfit]="o" [canSave]="true" (save)="save(o)" (wear)="wear(o)" />
            }
          </section>
        }

        <section class="section">
          <div class="quick">
            <a class="card" routerLink="/closet" [queryParams]="{ laundry: 1 }"><span class="n">{{ laundryCount() }}</span><span class="muted small">in laundry</span></a>
            <a class="card" routerLink="/stats"><span class="n">{{ api.items().length }}</span><span class="muted small">pieces</span></a>
            <a class="card" routerLink="/trip"><span class="n">🧳</span><span class="muted small">Pack a trip</span></a>
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .weather { display: flex; align-items: center; gap: 14px; }
    .weather, .locate { margin-bottom: 16px; }
    .weather .temp { font: 650 40px/1 Fraunces, serif; }
    .weather .hint { color: var(--accent); font-weight: 600; text-align: right; max-width: 40%; }
    .city { border: 0; background: none; padding: 4px 0 0; color: var(--accent); font-weight: 600; cursor: pointer; }
    .empty p { margin: 8px 0 16px; }
    .quick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .quick a { display: grid; gap: 2px; text-decoration: none; text-align: center; padding: 14px 8px; }
    .quick .n { font: 650 24px Fraunces, serif; }
  `,
})
export class TodayPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  occasions = OCCASIONS;
  icon = OCCASION_ICON;
  occasion = signal<string>(new Date().getDay() % 6 === 0 ? 'casual' : 'work');
  weather = signal<Weather | null>(null);
  needsLocation = signal(false);
  pickingCity = signal(false);
  city = signal('');
  loading = signal(false);
  error = signal('');
  result = signal<({ outfits: Suggestion[] } & AiMeta) | null>(null);
  laundryCount = computed(() => this.api.items().filter((i) => i.in_laundry).length);

  dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  greeting = (() => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; })();
  round = Math.round;

  async ngOnInit() {
    const [w, p] = await Promise.all([this.api.weather().catch(() => null), this.api.profile().catch(() => ({}))]);
    this.weather.set(w);
    this.city.set((p as { city?: string }).city ?? '');
    this.needsLocation.set(!w);
  }

  weatherHint(w: Weather) {
    if (w.rain_chance > 50) return 'Bring a jacket ☔';
    if (w.tmax - w.tmin > 12) return 'Dress in layers';
    if (w.temp < 8) return 'Bundle up 🧣';
    if (w.temp > 26) return 'Keep it light 🕶️';
    return '';
  }

  async setCity(c: City) {
    const w = await this.api.setCity(c);
    this.weather.set(w);
    this.city.set(c.label);
    this.needsLocation.set(!w);
    this.pickingCity.set(false);
    if (w && this.result()) this.toast.show('Weather updated — tap Suggest again for new picks');
  }

  async generate() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.result.set(await this.api.generateOutfits({ occasion: this.occasion(), count: 3 }));
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.loading.set(false);
    }
  }

  async save(o: Suggestion) {
    await this.api.saveOutfit({ ...o, occasion: this.occasion(), source: this.result()?.source });
    this.toast.show('Outfit saved');
  }

  async wear(o: Suggestion) {
    await this.api.logWear(o.item_ids);
    this.toast.show('Logged — enjoy your day! 👌');
  }
}
