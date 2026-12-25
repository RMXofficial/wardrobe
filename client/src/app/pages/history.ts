import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Item, today, WearLog } from '../api';
import { Toast } from '../ui/toast';

/** Month calendar of what was worn, so you can avoid repeating outfits with the same people. */
@Component({
  selector: 'history-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-head">
        <a class="btn ghost icon" routerLink="/more" aria-label="Back">←</a>
        <div class="spacer"><h1>Wear history</h1></div>
      </header>

      <div class="row month">
        <button class="btn ghost icon" (click)="shift(-1)" aria-label="Previous month">‹</button>
        <h2 class="spacer">{{ monthLabel() }}</h2>
        <button class="btn ghost icon" (click)="shift(1)" aria-label="Next month">›</button>
      </div>

      <div class="cal">
        @for (d of ['M','T','W','T','F','S','S']; track $index) { <span class="dow">{{ d }}</span> }
        @for (c of cells(); track $index) {
          @if (c) {
            <button class="day" [class.sel]="c.date === selected()" [class.today]="c.date === todayStr" (click)="selected.set(c.date)">
              <span class="num">{{ c.day }}</span>
              @if (c.thumb) { <img [src]="api.img(c.thumb)" alt="" /> }
            </button>
          } @else { <span></span> }
        }
      </div>

      <section class="section stack">
        <h3>{{ selectedLabel() }}</h3>
        @for (l of selectedLogs(); track l.id) {
          <div class="card row">
            <div class="strip spacer">@for (it of itemsFor(l.item_ids); track it.id) { <a [routerLink]="['/closet', it.id]"><img [src]="api.img(it.thumb)" [alt]="it.name" /></a> }</div>
            <button class="btn sm ghost" (click)="remove(l)" aria-label="Remove log">🗑</button>
          </div>
        } @empty { <p class="muted">Nothing logged for this day.</p> }
      </section>
    </div>
  `,
  styles: `
    .month { margin-bottom: 8px; text-align: center; }
    .cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
    .dow { text-align: center; font-size: 12px; color: var(--ink-3); font-weight: 600; }
    .day { position: relative; aspect-ratio: 3/4; border: 0; border-radius: 10px; background: var(--surface); padding: 0; overflow: hidden; cursor: pointer; color: var(--ink); }
    .day img { width: 100%; height: 100%; object-fit: cover; }
    .day .num { position: absolute; top: 3px; left: 5px; font-size: 11px; font-weight: 700; z-index: 1; text-shadow: 0 0 3px var(--surface); }
    .day.today { outline: 2px solid var(--ink-3); }
    .day.sel { outline: 2px solid var(--accent); }
    .strip { display: flex; gap: 6px; overflow-x: auto; }
    .strip img { width: 52px; height: 68px; object-fit: cover; border-radius: 8px; }
  `,
})
export class HistoryPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  todayStr = today();
  month = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  logs = signal<WearLog[]>([]);
  selected = signal(today());

  monthLabel = computed(() => this.month().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  selectedLabel = computed(() => new Date(this.selected() + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));
  selectedLogs = computed(() => this.logs().filter((l) => l.date === this.selected()));

  cells = computed(() => {
    const m = this.month();
    const first = (m.getDay() + 6) % 7; // Monday first
    const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const byDate = new Map<string, WearLog>();
    for (const l of this.logs()) if (!byDate.has(l.date)) byDate.set(l.date, l);
    const out: ({ day: number; date: string; thumb: string | null } | null)[] = Array(first).fill(null);
    for (let d = 1; d <= n; d++) {
      const date = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const log = byDate.get(date);
      const top = log ? this.itemsFor(log.item_ids).sort((a, b) => rank(a) - rank(b))[0] : null;
      out.push({ day: d, date, thumb: top?.thumb ?? null });
    }
    return out;
  });

  async ngOnInit() { await this.load(); }

  async load() {
    const m = this.month();
    const pad = (n: number) => String(n).padStart(2, '0');
    const from = `${m.getFullYear()}-${pad(m.getMonth() + 1)}-01`;
    const to = `${m.getFullYear()}-${pad(m.getMonth() + 1)}-31`;
    this.logs.set(await this.api.wearLog(from, to));
  }

  shift(n: number) {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + n, 1));
    this.load();
  }

  itemsFor(ids: number[]): Item[] {
    const map = this.api.byId();
    return ids.map((id) => map.get(id)).filter((i): i is Item => !!i);
  }

  async remove(l: WearLog) {
    await this.api.deleteWear(l.id);
    this.logs.update((list) => list.filter((x) => x.id !== l.id));
    this.toast.show('Removed');
  }
}

/** Show the most recognisable piece of an outfit in the calendar cell. */
function rank(i: Item) {
  return ['dress', 'top', 'outerwear', 'bottom', 'shoes', 'bag', 'accessory'].indexOf(i.category);
}
