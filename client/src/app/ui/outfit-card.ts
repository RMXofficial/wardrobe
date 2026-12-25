import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, Item, Suggestion } from '../api';

/** Flat-lay style card of an outfit: item photos, why it works, and actions. */
@Component({
  selector: 'outfit-card',
  imports: [RouterLink],
  template: `
    <article class="card outfit">
      <div class="lay" [class.many]="items().length > 4">
        @for (it of items(); track it.id) {
          <a class="thumb" [routerLink]="['/closet', it.id]">
            <img [src]="api.img(it.thumb)" [alt]="it.name" loading="lazy" />
            @if (it.in_laundry) { <span class="badge warn tag">laundry</span> }
          </a>
        }
        @if (missing() > 0) { <div class="thumb gone">{{ missing() }} removed</div> }
      </div>
      <div class="body">
        <div class="row">
          <h3>{{ outfit().name }}</h3>
          <span class="spacer"></span>
          @if (badge()) { <span class="badge accent">{{ badge() }}</span> }
        </div>
        @if (outfit().reasoning) { <p class="muted small">{{ outfit().reasoning }}</p> }
        @if (outfit().tip) { <p class="tip small">💡 {{ outfit().tip }}</p> }
        <div class="row wrap actions">
          @if (canSave()) { <button class="btn sm ghost" (click)="save.emit()">♡ Save</button> }
          @if (favorite() !== null) {
            <button class="btn sm ghost" (click)="toggleFavorite.emit()">{{ favorite() ? '★ Favourite' : '☆ Favourite' }}</button>
          }
          <button class="btn sm accent" (click)="wear.emit()">✓ Wear today</button>
          @if (canRemove()) { <button class="btn sm ghost" (click)="remove.emit()" aria-label="Delete outfit">🗑</button> }
        </div>
      </div>
    </article>
  `,
  styles: `
    .outfit { padding: 0; overflow: hidden; }
    .lay { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 8px; background: var(--surface-2); }
    .lay .thumb { border-radius: 10px; }
    .lay.many { grid-template-columns: repeat(5, 1fr); }
    .tag { position: absolute; left: 4px; bottom: 4px; font-size: 10px; }
    .gone { display: grid; place-items: center; font-size: 11px; color: var(--ink-3); text-align: center; }
    .body { padding: 12px 16px 16px; display: grid; gap: 6px; }
    p { margin: 0; }
    .tip { color: var(--ink-2); }
    .actions { margin-top: 6px; }
  `,
})
export class OutfitCard {
  api = inject(Api);
  outfit = input.required<Suggestion>();
  badge = input<string>('');
  canSave = input(false);
  canRemove = input(false);
  favorite = input<boolean | null>(null);
  save = output();
  wear = output();
  remove = output();
  toggleFavorite = output();

  items = computed(() => {
    const map = this.api.byId();
    return this.outfit().item_ids.map((id) => map.get(id)).filter((i): i is Item => !!i);
  });
  missing = computed(() => this.outfit().item_ids.length - this.items().length);
}
