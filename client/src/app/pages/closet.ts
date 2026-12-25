import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Api, CATEGORIES, CATEGORY_ICON, errorText } from '../api';
import { Toast } from '../ui/toast';

@Component({
  selector: 'closet-page',
  imports: [RouterLink, FormsModule],
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Closet</h1><p>{{ api.items().length }} pieces</p></div>
        <button class="btn accent" (click)="sheet.set(true)">＋ Add</button>
      </header>

      <input class="search" type="search" placeholder="Search name, colour, brand…" [(ngModel)]="query" />

      <div class="chips">
        <button class="chip" [class.on]="filter() === 'all'" (click)="filter.set('all')">All</button>
        <button class="chip" [class.on]="filter() === 'fav'" (click)="filter.set('fav')">★ Favourites</button>
        @for (c of categories; track c) {
          @if (counts()[c]) {
            <button class="chip" [class.on]="filter() === c" (click)="filter.set(c)">{{ icon[c] }} {{ c }} · {{ counts()[c] }}</button>
          }
        }
        <button class="chip" [class.on]="filter() === 'laundry'" (click)="filter.set('laundry')">🧺 Laundry</button>
        <button class="chip" [class.on]="filter() === 'idle'" (click)="filter.set('idle')">💤 Not worn</button>
      </div>

      @if (!api.itemsLoaded()) {
        <div class="grid">@for (i of [1,2,3,4,5,6]; track i) { <div class="thumb skeleton"></div> }</div>
      } @else if (!visible().length) {
        <div class="empty">
          <div class="big">{{ api.items().length ? '🔍' : '📸' }}</div>
          <p>{{ api.items().length ? 'Nothing matches.' : 'Your closet is empty. Add photos of your clothes to get started.' }}</p>
          @if (!api.items().length) { <button class="btn accent" (click)="sheet.set(true)">Add your first clothes</button> }
        </div>
      } @else {
        <div class="grid">
          @for (it of visible(); track it.id) {
            <a class="thumb" [routerLink]="['/closet', it.id]" [class.dim]="it.in_laundry">
              <img [src]="api.img(it.thumb)" [alt]="it.name" loading="lazy" />
              @if (it.favorite) { <span class="fav">★</span> }
              @if (it.in_laundry) { <span class="badge warn tag">laundry</span> }
              @else if (!it.ai_tagged && api.taggingPending()) { <span class="badge tag"><span class="spinner"></span></span> }
            </a>
          }
        </div>
      }
    </div>

    @if (sheet()) {
      <div class="sheet-backdrop" (click)="sheet.set(false)">
        <div class="sheet stack" (click)="$event.stopPropagation()">
          <h2>Add clothes</h2>
          <p class="muted small">
            @if (api.health()?.ai?.vision) { Photos are tagged automatically by AI (type, colours, season, formality). You can fix anything later. }
            @else { Tip: pick the category first. Colours are detected from the photo; add your API key later for full AI tagging. }
          </p>
          <label class="field">Category
            <select [(ngModel)]="uploadCategory">
              <option value="">{{ api.health()?.ai?.vision ? '✨ Let AI decide' : 'Top (default)' }}</option>
              @for (c of categories; track c) { <option [value]="c">{{ icon[c] }} {{ c }}</option> }
            </select>
          </label>
          <label class="btn block accent">
            📷 Take a photo
            <input type="file" accept="image/*" capture="environment" hidden (change)="upload($event)" />
          </label>
          <label class="btn block ghost">
            🖼️ Choose from gallery (many at once)
            <input type="file" accept="image/*" multiple hidden (change)="upload($event)" />
          </label>
          @if (uploading()) { <div class="banner info row"><span class="spinner"></span> Uploading {{ uploading() }} photo(s)…</div> }
          <p class="muted small">Best results: one item per photo, laid flat or on a hanger, plain background, good light.</p>
        </div>
      </div>
    }
  `,
  styles: `
    .search { margin-bottom: 10px; }
    .dim img { opacity: .55; }
    .fav { position: absolute; top: 6px; right: 8px; color: #f5b301; text-shadow: 0 1px 2px rgb(0 0 0 / 40%); }
    .tag { position: absolute; left: 6px; bottom: 6px; }
    .tag .spinner { width: 10px; height: 10px; }
  `,
})
export class ClosetPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  laundry = input<string>();
  categories = CATEGORIES;
  icon = CATEGORY_ICON;
  filter = signal<string>('all');
  query = signal('');
  sheet = signal(false);
  uploading = signal(0);
  uploadCategory = '';

  ngOnInit() {
    if (this.laundry()) this.filter.set('laundry');
  }

  counts = computed(() => {
    const c: Record<string, number> = {};
    for (const it of this.api.items()) c[it.category] = (c[it.category] ?? 0) + 1;
    return c;
  });

  visible = computed(() => {
    const f = this.filter();
    const q = this.query().trim().toLowerCase();
    return this.api.items().filter((it) => {
      if (f === 'fav' && !it.favorite) return false;
      if (f === 'laundry' && !it.in_laundry) return false;
      if (f === 'idle' && it.times_worn > 0) return false;
      if ((CATEGORIES as readonly string[]).includes(f) && it.category !== f) return false;
      if (!q) return true;
      const hay = [it.name, it.subcategory, it.brand, it.material, ...it.colors.map((c) => c.name), ...it.styles].join(' ').toLowerCase();
      return hay.includes(q);
    });
  });

  async upload(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.uploading.set(files.length);
    try {
      // upload in batches so huge gallery selections don't time out on mobile data
      for (let i = 0; i < files.length; i += 8) {
        await this.api.uploadItems(files.slice(i, i + 8), this.uploadCategory || undefined);
        this.uploading.set(Math.max(0, files.length - i - 8));
      }
      this.toast.show(`Added ${files.length} item${files.length > 1 ? 's' : ''}`);
      this.sheet.set(false);
      this.filter.set('all');
    } catch (e) {
      this.toast.show(errorText(e));
    } finally {
      this.uploading.set(0);
    }
  }
}
