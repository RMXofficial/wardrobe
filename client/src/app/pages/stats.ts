import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, CATEGORY_ICON, Stats } from '../api';

@Component({
  selector: 'stats-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-head">
        <a class="btn ghost icon" routerLink="/more" aria-label="Back">←</a>
        <div class="spacer"><h1>Insights</h1><p>How you actually use your wardrobe</p></div>
      </header>

      @if (s(); as s) {
        <div class="kpis">
          <div class="card"><span class="n">{{ s.total }}</span><span class="muted small">pieces</span></div>
          <div class="card"><span class="n">{{ s.utilisation }}%</span><span class="muted small">ever worn</span></div>
          <div class="card"><span class="n">{{ s.streak }}🔥</span><span class="muted small">day log streak</span></div>
          <div class="card"><span class="n">{{ money(s.totalValue) }}</span><span class="muted small">wardrobe value</span></div>
        </div>

        <section class="section card stack">
          <h2>By category</h2>
          @for (c of categories(); track c.name) {
            <div class="bar-row">
              <span class="small">{{ icon[c.name] }} {{ c.name }}</span>
              <div class="bar"><div [style.width.%]="c.pct"></div></div>
              <span class="small muted">{{ c.n }}</span>
            </div>
          }
        </section>

        @if (s.colors.length) {
          <section class="section card stack">
            <h2>Your palette</h2>
            <div class="palette">
              @for (c of s.colors; track c.hex) { <div [style.background]="c.hex" [style.flex-grow]="c.count" [title]="c.name"></div> }
            </div>
          </section>
        }

        @if (s.costPerWear.length) {
          <section class="section card stack">
            <h2>Cost per wear</h2>
            <p class="muted small">Highest first — wear these more to get your money's worth.</p>
            @for (c of s.costPerWear.slice(0, 6); track c.id) {
              <a class="row line" [routerLink]="['/closet', c.id]">
                <img [src]="api.img(c.thumb)" [alt]="c.name" />
                <span class="spacer">{{ c.name }}<br /><span class="muted small">{{ money(c.price) }} · worn {{ c.times_worn }}×</span></span>
                <strong>{{ money(c.cpw) }}</strong>
              </a>
            }
          </section>
        }

        @if (s.mostWorn.length) {
          <section class="section">
            <h2>Most worn</h2>
            <div class="strip">
              @for (it of s.mostWorn; track it.id) {
                <a [routerLink]="['/closet', it.id]" class="thumb"><img [src]="api.img(it.thumb)" [alt]="it.name" /><span class="badge cnt">{{ it.times_worn }}×</span></a>
              }
            </div>
          </section>
        }

        @if (s.neverWorn.length) {
          <section class="section">
            <h2>Never worn · {{ s.neverWorn.length }}</h2>
            <div class="strip">
              @for (it of s.neverWorn; track it.id) { <a [routerLink]="['/closet', it.id]" class="thumb"><img [src]="api.img(it.thumb)" [alt]="it.name" /></a> }
            </div>
          </section>
        }
      } @else {
        <div class="skeleton" style="height: 240px"></div>
      }
    </div>
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .kpis .card { display: grid; gap: 2px; padding: 14px; }
    .n { font: 650 26px Fraunces, serif; }
    .bar-row { display: grid; grid-template-columns: 110px 1fr 28px; gap: 8px; align-items: center; text-transform: capitalize; }
    .bar { height: 10px; background: var(--surface-2); border-radius: 5px; overflow: hidden; }
    .bar div { height: 100%; background: var(--accent); border-radius: 5px; }
    .palette { display: flex; height: 48px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); }
    .palette div { flex-basis: 0; }
    .line { text-decoration: none; }
    .line img { width: 40px; height: 52px; object-fit: cover; border-radius: 8px; }
    .strip { display: flex; gap: 8px; overflow-x: auto; }
    .strip .thumb { width: 84px; flex: none; }
    .cnt { position: absolute; bottom: 4px; left: 4px; }
  `,
})
export class StatsPage implements OnInit {
  api = inject(Api);
  icon = CATEGORY_ICON;
  s = signal<Stats | null>(null);
  currency = signal('€');

  categories = computed(() => {
    const s = this.s();
    if (!s) return [];
    const max = Math.max(1, ...Object.values(s.byCategory));
    return Object.entries(s.byCategory).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n, pct: (n / max) * 100 }));
  });

  async ngOnInit() {
    const [s, p] = await Promise.all([this.api.stats(), this.api.profile()]);
    if (p.currency) this.currency.set(p.currency);
    this.s.set(s);
  }

  money(v: number) { return `${this.currency()}${v >= 100 ? Math.round(v) : v.toFixed(2).replace(/\.00$/, '')}`; }
}
