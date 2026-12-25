import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AiMeta, Api, CATEGORIES, CATEGORY_ICON, errorText, Item, OCCASIONS, PATTERNS, SEASONS, Suggestion } from '../api';
import { OutfitCard } from '../ui/outfit-card';
import { AiNote } from '../ui/ai-note';
import { Toast } from '../ui/toast';

type Draft = Omit<Item, 'colors' | 'styles'> & { colorsText: string; colorHex: string; stylesText: string };

@Component({
  selector: 'item-detail-page',
  imports: [FormsModule, RouterLink, OutfitCard, AiNote],
  template: `
    @if (item(); as it) {
      <div class="page">
        <header class="page-head">
          <a class="btn ghost icon" routerLink="/closet" aria-label="Back">←</a>
          <span class="spacer"></span>
          <button class="btn ghost icon" (click)="toggle('favorite')" [attr.aria-label]="it.favorite ? 'Unfavourite' : 'Favourite'">{{ it.favorite ? '★' : '☆' }}</button>
        </header>

        <div class="hero"><img [src]="api.img(it.image)" [alt]="it.name" /></div>

        <div class="titlebar">
          <h1>{{ it.name || 'Untitled' }}</h1>
          <div class="row wrap">
            <span class="badge">{{ icon[it.category] }} {{ it.category }}</span>
            @for (c of it.colors; track $index) { <span class="badge"><i class="dot" [style.background]="c.hex"></i>{{ c.name }}</span> }
            <span class="badge">{{ it.times_worn ? 'worn ' + it.times_worn + '×' : 'never worn' }}</span>
            @if (it.price && it.times_worn) { <span class="badge good">{{ (it.price / it.times_worn).toFixed(2) }}/wear</span> }
          </div>
        </div>

        <div class="row wrap actions">
          <button class="btn accent" (click)="wearToday()">✓ Wore it today</button>
          <button class="btn ghost" (click)="toggle('in_laundry')">{{ it.in_laundry ? '✓ Clean now' : '🧺 To laundry' }}</button>
        </div>

        <section class="section">
          <h2>Style this piece</h2>
          <div class="chips">
            @for (o of occasions; track o) { <button class="chip" [class.on]="occasion() === o" (click)="occasion.set(o)">{{ o }}</button> }
          </div>
          <button class="btn block" (click)="styleIt()" [disabled]="styling()">
            @if (styling()) { <span class="spinner"></span> Thinking… } @else { ✨ Outfits with this }
          </button>
          @if (styled(); as s) {
            <div class="stack styled">
              <ai-note [source]="s.source" [warning]="s.warning" />
              @for (o of s.outfits; track $index) { <outfit-card [outfit]="o" [canSave]="true" (save)="saveOutfit(o)" (wear)="wearOutfit(o)" /> }
            </div>
          }
        </section>

        @if (draft(); as d) {
          <section class="section card stack">
            <div class="row"><h2>Details</h2><span class="spacer"></span>
              @if (api.health()?.ai?.vision) {
                <button class="btn sm ghost" (click)="retag()" [disabled]="retagging()">@if (retagging()) { <span class="spinner"></span> } ✨ Re-tag with AI</button>
              }
            </div>
            <label class="field">Name <input [(ngModel)]="d.name" /></label>
            <div class="two">
              <label class="field">Category
                <select [(ngModel)]="d.category">@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }</select>
              </label>
              <label class="field">Type <input [(ngModel)]="d.subcategory" placeholder="e.g. jeans" /></label>
            </div>
            <div class="two">
              <label class="field">Colours <input [(ngModel)]="d.colorsText" placeholder="navy, white" /></label>
              <label class="field">Main colour <input type="color" [(ngModel)]="d.colorHex" class="color" /></label>
            </div>
            <div class="two">
              <label class="field">Pattern
                <select [(ngModel)]="d.pattern">@for (p of patterns; track p) { <option [value]="p">{{ p }}</option> }</select>
              </label>
              <label class="field">Material <input [(ngModel)]="d.material" /></label>
            </div>
            <label class="field">Formality: {{ formalityLabel[d.formality] }}
              <input type="range" min="1" max="5" step="1" [(ngModel)]="d.formality" />
            </label>
            <div class="field">Seasons
              <div class="row wrap">
                @for (s of seasons; track s) {
                  <button type="button" class="chip" [class.on]="d.seasons.includes(s)" (click)="toggleSeason(d, s)">{{ s }}</button>
                }
              </div>
            </div>
            <label class="field">Style tags <input [(ngModel)]="d.stylesText" placeholder="minimal, classic" /></label>
            <div class="two">
              <label class="field">Brand <input [(ngModel)]="d.brand" /></label>
              <label class="field">Price <input type="number" inputmode="decimal" [(ngModel)]="d.price" /></label>
            </div>
            <label class="field">Notes <textarea [(ngModel)]="d.notes" placeholder="Fit, care, where you bought it…"></textarea></label>
            <button class="btn block" (click)="saveDraft(d)">Save changes</button>
          </section>
        }

        <section class="section row wrap">
          <button class="btn ghost" (click)="archive()">📦 Archive (donated/sold)</button>
          <span class="spacer"></span>
          <button class="btn danger" (click)="remove()">Delete</button>
        </section>
      </div>
    } @else if (api.itemsLoaded()) {
      <div class="page empty"><p>Item not found.</p><a class="btn" routerLink="/closet">Back to closet</a></div>
    }
  `,
  styles: `
    .hero { border-radius: 20px; overflow: hidden; background: var(--surface-2); max-height: 60vh; display: grid; place-items: center; }
    .hero img { max-height: 60vh; object-fit: contain; }
    .titlebar { margin: 16px 0 8px; display: grid; gap: 8px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; border: 1px solid var(--line); }
    .actions { margin: 8px 0; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .color { padding: 4px !important; height: 46px; }
    .styled { margin-top: 12px; }
    input[type=range] { padding: 0 !important; border: 0 !important; accent-color: var(--accent); }
  `,
})
export class ItemDetailPage {
  api = inject(Api);
  toast = inject(Toast);
  router = inject(Router);
  id = input.required<string>();

  categories = CATEGORIES;
  patterns = PATTERNS;
  seasons = SEASONS;
  occasions = OCCASIONS;
  icon = CATEGORY_ICON;
  formalityLabel: Record<number, string> = { 1: 'Lounge / gym', 2: 'Casual', 3: 'Smart casual', 4: 'Business', 5: 'Formal' };

  item = computed(() => this.api.byId().get(Number(this.id())));
  draft = signal<Draft | null>(null);
  occasion = signal('casual');
  styling = signal(false);
  retagging = signal(false);
  styled = signal<({ outfits: Suggestion[] } & AiMeta) | null>(null);

  constructor() {
    // (re)build the edit form when the item changes, e.g. after AI tagging finishes
    effect(() => {
      const it = this.item();
      if (!it) return;
      this.draft.set({
        ...it,
        colorsText: it.colors.map((c) => c.name).join(', '),
        colorHex: it.colors[0]?.hex ?? '#888888',
        stylesText: it.styles.join(', '),
        seasons: [...it.seasons],
      });
    });
  }

  toggleSeason(d: Draft, s: string) {
    d.seasons = d.seasons.includes(s) ? d.seasons.filter((x) => x !== s) : [...d.seasons, s];
  }

  async saveDraft(d: Draft) {
    const names = d.colorsText.split(',').map((s) => s.trim()).filter(Boolean);
    const old = this.item()!.colors;
    const colors = (names.length ? names : ['']).map((name, i) => ({ name, hex: i === 0 ? d.colorHex : old[i]?.hex ?? d.colorHex }));
    await this.api.updateItem(d.id, {
      name: d.name, category: d.category, subcategory: d.subcategory, colors, pattern: d.pattern, material: d.material,
      formality: Number(d.formality), seasons: d.seasons, styles: d.stylesText.split(',').map((s) => s.trim()).filter(Boolean),
      brand: d.brand, price: d.price === null || (d.price as unknown) === '' ? null : Number(d.price), notes: d.notes,
    });
    this.toast.show('Saved');
  }

  async toggle(field: 'favorite' | 'in_laundry') {
    const it = this.item()!;
    await this.api.updateItem(it.id, { [field]: !it[field] });
  }

  async wearToday() {
    await this.api.logWear([this.item()!.id]);
    this.toast.show('Logged as worn today');
  }

  async styleIt() {
    this.styling.set(true);
    try {
      this.styled.set(await this.api.generateOutfits({ occasion: this.occasion(), count: 2, anchorId: this.item()!.id }));
    } catch (e) {
      this.toast.show(errorText(e));
    } finally {
      this.styling.set(false);
    }
  }

  async saveOutfit(o: Suggestion) {
    await this.api.saveOutfit({ ...o, occasion: this.occasion(), source: this.styled()?.source });
    this.toast.show('Outfit saved');
  }

  async wearOutfit(o: Suggestion) {
    await this.api.logWear(o.item_ids);
    this.toast.show('Logged as worn today');
  }

  async retag() {
    this.retagging.set(true);
    try {
      await this.api.retagItem(this.item()!.id);
      this.toast.show('Re-tagged ✨');
    } catch (e) {
      this.toast.show(errorText(e));
    } finally {
      this.retagging.set(false);
    }
  }

  async archive() {
    if (!confirm('Archive this item? It stays in your history but won\'t be used in outfits.')) return;
    await this.api.updateItem(this.item()!.id, { status: 'archived' });
    await this.api.loadItems();
    this.toast.show('Archived');
    this.router.navigate(['/closet']);
  }

  async remove() {
    if (!confirm('Delete this item and its photo?')) return;
    await this.api.deleteItem(this.item()!.id);
    this.router.navigate(['/closet']);
  }
}
