import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AiMeta, Api, CATEGORY_ICON, errorText, OCCASION_ICON, OCCASIONS, Outfit, Suggestion } from '../api';
import { OutfitCard } from '../ui/outfit-card';
import { AiNote } from '../ui/ai-note';
import { Toast } from '../ui/toast';

@Component({
  selector: 'outfits-page',
  imports: [OutfitCard, AiNote, FormsModule],
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Outfits</h1><p>Generate, save, and build your own</p></div>
        <button class="btn ghost" (click)="openBuilder()">✂︎ Build</button>
      </header>

      <div class="card stack">
        <div class="chips">
          @for (o of occasions; track o) {
            <button class="chip" [class.on]="occasion() === o" (click)="occasion.set(o)">{{ icon[o] }} {{ o }}</button>
          }
        </div>
        <div class="row">
          <span class="muted small">How many?</span>
          @for (n of [2, 3, 4, 6]; track n) { <button class="chip" [class.on]="count() === n" (click)="count.set(n)">{{ n }}</button> }
        </div>
        <button class="btn block accent" (click)="generate()" [disabled]="loading()">
          @if (loading()) { <span class="spinner"></span> Styling… } @else { ✨ Generate outfits }
        </button>
      </div>

      @if (error()) { <div class="banner error section">{{ error() }}</div> }

      @if (result(); as r) {
        <section class="section stack">
          <div class="row"><h2>Fresh ideas</h2><span class="spacer"></span><ai-note [source]="r.source" [warning]="r.warning" /></div>
          @for (o of r.outfits; track $index) {
            <outfit-card [outfit]="o" [canSave]="true" (save)="save(o, r.source)" (wear)="wear(o)" />
          }
        </section>
      }

      <section class="section stack">
        <h2>Saved ({{ saved().length }})</h2>
        @for (o of saved(); track o.id) {
          <outfit-card [outfit]="o" [badge]="o.occasion" [favorite]="o.favorite" [canRemove]="true"
            (toggleFavorite)="favorite(o)" (wear)="wear(o, o.id)" (remove)="remove(o)" />
        } @empty {
          <p class="muted">No saved outfits yet. Tap ♡ Save on a suggestion you like.</p>
        }
      </section>
    </div>

    @if (builder()) {
      <div class="sheet-backdrop" (click)="builder.set(false)">
        <div class="sheet stack" (click)="$event.stopPropagation()">
          <h2>Build an outfit</h2>
          <input [(ngModel)]="buildName" placeholder="Name (optional)" />
          <div class="grid">
            @for (it of api.items(); track it.id) {
              <button class="thumb pick" [class.on]="picked().has(it.id)" (click)="togglePick(it.id)">
                <img [src]="api.img(it.thumb)" [alt]="it.name" loading="lazy" />
                <span class="cat">{{ cat[it.category] }}</span>
              </button>
            }
          </div>
          <button class="btn block accent" [disabled]="picked().size < 2" (click)="saveBuilt()">Save outfit ({{ picked().size }} pieces)</button>
        </div>
      </div>
    }
  `,
  styles: `
    .pick { border: 3px solid transparent; padding: 0; cursor: pointer; }
    .pick.on { border-color: var(--accent); }
    .pick .cat { position: absolute; top: 4px; left: 6px; font-size: 14px; }
  `,
})
export class OutfitsPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  occasions = OCCASIONS;
  icon = OCCASION_ICON;
  cat = CATEGORY_ICON;
  occasion = signal('casual');
  count = signal(3);
  loading = signal(false);
  error = signal('');
  result = signal<({ outfits: Suggestion[] } & AiMeta) | null>(null);
  saved = signal<Outfit[]>([]);
  builder = signal(false);
  picked = signal(new Set<number>());
  buildName = '';

  async ngOnInit() { this.saved.set(await this.api.outfits()); }

  async generate() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.result.set(await this.api.generateOutfits({ occasion: this.occasion(), count: this.count() }));
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.loading.set(false);
    }
  }

  async save(o: Suggestion, source: string) {
    const created = await this.api.saveOutfit({ ...o, occasion: this.occasion(), source });
    this.saved.update((l) => [created, ...l]);
    this.result.update((r) => r && { ...r, outfits: r.outfits.filter((x) => x !== o) });
    this.toast.show('Saved');
  }

  async wear(o: Suggestion, outfitId: number | null = null) {
    await this.api.logWear(o.item_ids, outfitId);
    this.toast.show('Logged as worn today');
  }

  async favorite(o: Outfit) {
    const u = await this.api.updateOutfit(o.id, { favorite: !o.favorite });
    this.saved.update((l) => l.map((x) => (x.id === o.id ? u : x)));
  }

  async remove(o: Outfit) {
    if (!confirm(`Delete "${o.name}"?`)) return;
    await this.api.deleteOutfit(o.id);
    this.saved.update((l) => l.filter((x) => x.id !== o.id));
  }

  openBuilder() {
    this.picked.set(new Set());
    this.buildName = '';
    this.builder.set(true);
  }

  togglePick(id: number) {
    this.picked.update((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async saveBuilt() {
    const created = await this.api.saveOutfit({ name: this.buildName || 'My outfit', item_ids: [...this.picked()], source: 'manual' });
    this.saved.update((l) => [created, ...l]);
    this.builder.set(false);
    this.toast.show('Outfit saved');
  }
}
