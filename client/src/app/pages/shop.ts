import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, CATEGORIES, CATEGORY_ICON, errorText, Item, PurchaseVerdict, ShoppingAdvice, WishItem } from '../api';
import { AiNote } from '../ui/ai-note';
import { Toast } from '../ui/toast';

@Component({
  selector: 'shop-page',
  imports: [FormsModule, RouterLink, AiNote],
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Shopping</h1><p>Buy smarter, own less, wear more</p></div></header>

      <div class="seg">
        <button [class.on]="tab() === 'advice'" (click)="tab.set('advice')">Advice</button>
        <button [class.on]="tab() === 'check'" (click)="tab.set('check')">Should I buy?</button>
        <button [class.on]="tab() === 'wish'" (click)="tab.set('wish')">Wishlist · {{ wantCount() }}</button>
      </div>

      @switch (tab()) {
        @case ('advice') {
          <button class="btn block accent" (click)="runAdvice()" [disabled]="loading()">
            @if (loading()) { <span class="spinner"></span> Analysing your wardrobe… } @else { ✨ {{ advice() ? 'Refresh analysis' : 'Analyse my wardrobe' }} }
          </button>
          @if (advice(); as a) {
            <div class="stack section">
              <div class="row"><span class="muted small">{{ when(a.at) }}</span><span class="spacer"></span><ai-note [source]="a.source" [warning]="a.warning" /></div>
              <p class="summary">{{ a.summary }}</p>

              <h2>🛒 Worth buying</h2>
              @for (b of a.buy; track $index) {
                <div class="card stack tight">
                  <div class="row"><strong>{{ icon[b.category] }} {{ b.name }}</strong><span class="spacer"></span>
                    <span class="badge" [class.bad]="b.priority === 'high'" [class.warn]="b.priority === 'medium'">{{ b.priority }}</span></div>
                  <p class="muted small">{{ b.reason }}</p>
                  @if (b.pairs_with_ids.length) {
                    <div class="mini">
                      <span class="small muted">Goes with</span>
                      @for (it of itemsFor(b.pairs_with_ids); track it.id) { <a [routerLink]="['/closet', it.id]"><img [src]="api.img(it.thumb)" [alt]="it.name" /></a> }
                    </div>
                  }
                  <button class="btn sm ghost" (click)="addWish(b.name, b.category, b.reason, b.priority)">＋ Wishlist</button>
                </div>
              } @empty { <p class="muted">Nothing essential is missing. 🎉</p> }

              <h2>🚫 Don't buy</h2>
              @for (v of a.avoid; track $index) {
                <div class="card tight"><strong>{{ v.what }}</strong><p class="muted small">{{ v.reason }}</p></div>
              }

              @if (a.declutter.length) {
                <h2>📦 Consider letting go</h2>
                @for (d of a.declutter; track d.item_id) {
                  @if (api.byId().get(d.item_id); as it) {
                    <a class="card row tight decl" [routerLink]="['/closet', it.id]">
                      <img [src]="api.img(it.thumb)" [alt]="it.name" />
                      <div><strong>{{ it.name }}</strong><p class="muted small">{{ d.reason }}</p></div>
                    </a>
                  }
                }
              }
            </div>
          } @else if (!loading()) {
            <p class="muted section">Get a personal read of your wardrobe: the gaps worth filling, what you already have too much of, and what you could let go.</p>
          }
        }

        @case ('check') {
          <div class="card stack">
            <p class="muted small">In a shop? Snap the item and see how well it fits with what you already own before you pay.</p>
            <label class="field">What is it?
              <select [(ngModel)]="checkCategory">@for (c of categories; track c) { <option [value]="c">{{ icon[c] }} {{ c }}</option> }</select>
            </label>
            <label class="field">How dressy? <input type="range" min="1" max="5" [(ngModel)]="checkFormality" /></label>
            <label class="btn block accent">
              @if (checking()) { <span class="spinner"></span> Checking… } @else { 📷 Photo of the item }
              <input type="file" accept="image/*" capture="environment" hidden (change)="check($event)" [disabled]="checking()" />
            </label>
          </div>
          @if (checkPreview()) { <img class="preview section" [src]="checkPreview()" alt="Item you are considering" /> }
          @if (verdict(); as v) {
            <div class="card stack section verdict" [class]="v.verdict">
              <div class="row">
                <div class="score">{{ v.score }}</div>
                <div><h2>{{ v.headline }}</h2><span class="badge">{{ v.verdict }}</span> <ai-note [source]="v.source" [warning]="v.warning" /></div>
              </div>
              @if (v.item.name && v.source === 'ai') { <p class="small muted">Looks like: {{ v.item.name }}</p> }
              <p>{{ v.reason }}</p>
              @if (v.pairs_with_ids.length) {
                <div class="mini"><span class="small muted">Pairs with</span>
                  @for (it of itemsFor(v.pairs_with_ids); track it.id) { <img [src]="api.img(it.thumb)" [alt]="it.name" /> }</div>
              }
              @if (v.similar_item_ids.length) {
                <div class="mini"><span class="small muted">You already own</span>
                  @for (it of itemsFor(v.similar_item_ids); track it.id) { <img [src]="api.img(it.thumb)" [alt]="it.name" /> }</div>
              }
              @if (v.outfit_ideas.length) { <ul class="small">@for (o of v.outfit_ideas; track $index) { <li>{{ o }}</li> }</ul> }
              <button class="btn sm ghost" (click)="addWish(v.item.name || 'New ' + checkCategory, checkCategory, v.headline, v.verdict === 'buy' ? 'high' : 'low')">＋ Wishlist</button>
            </div>
          }
        }

        @case ('wish') {
          <form class="row" (submit)="$event.preventDefault(); addWish(newWish, '', '', 'medium'); newWish = ''">
            <input [(ngModel)]="newWish" name="w" placeholder="Add something you want…" />
            <button class="btn" [disabled]="!newWish.trim()">Add</button>
          </form>
          <div class="stack section">
            @for (w of wishlist(); track w.id) {
              <div class="card row tight" [class.done]="w.status !== 'want'">
                <div class="spacer">
                  <strong>{{ w.name }}</strong>
                  @if (w.reason) { <p class="muted small">{{ w.reason }}</p> }
                  <span class="badge">{{ w.status === 'want' ? w.priority : w.status }}</span>
                </div>
                @if (w.status === 'want') {
                  <button class="btn sm ghost" (click)="setWish(w, 'bought')" aria-label="Bought">✓</button>
                  <button class="btn sm ghost" (click)="setWish(w, 'skipped')" aria-label="Skip">✕</button>
                } @else {
                  <button class="btn sm ghost" (click)="removeWish(w)" aria-label="Delete">🗑</button>
                }
              </div>
            } @empty { <p class="muted">Your wishlist is empty. Add ideas from the Advice tab.</p> }
          </div>
        }
      }
    </div>
  `,
  styles: `
    .seg { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--surface-2); border-radius: 999px; padding: 4px; margin-bottom: 16px; }
    .seg button { border: 0; background: none; font: 600 13px Inter, sans-serif; color: var(--ink-2); min-height: 36px; border-radius: 999px; cursor: pointer; }
    .seg button.on { background: var(--surface); color: var(--ink); box-shadow: var(--shadow); }
    .summary { font-size: 16px; margin: 0; }
    .tight { gap: 6px; padding: 12px 14px; }
    .tight p { margin: 0; }
    .mini { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .mini img { width: 40px; height: 52px; object-fit: cover; border-radius: 8px; }
    .decl { text-decoration: none; }
    .decl img { width: 52px; height: 68px; object-fit: cover; border-radius: 8px; }
    .preview { max-height: 240px; border-radius: 16px; margin-inline: auto; }
    .verdict { border-left: 6px solid var(--warn); }
    .verdict.buy { border-color: var(--good); }
    .verdict.skip { border-color: var(--bad); }
    .score { font: 650 40px/1 Fraunces, serif; min-width: 64px; }
    .done { opacity: .6; }
    input[type=range] { padding: 0 !important; border: 0 !important; accent-color: var(--accent); }
  `,
})
export class ShopPage implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  categories = CATEGORIES;
  icon = CATEGORY_ICON as Record<string, string>;
  tab = signal<'advice' | 'check' | 'wish'>('advice');
  loading = signal(false);
  advice = signal<ShoppingAdvice | null>(null);
  checking = signal(false);
  checkPreview = signal<string | null>(null);
  verdict = signal<PurchaseVerdict | null>(null);
  wishlist = signal<WishItem[]>([]);
  wantCount = computed(() => this.wishlist().filter((w) => w.status === 'want').length);
  checkCategory = 'top';
  checkFormality = 2;
  newWish = '';

  async ngOnInit() {
    const [a, w] = await Promise.all([this.api.lastShopping(), this.api.wishlist()]);
    this.advice.set(a);
    this.wishlist.set(w);
  }

  itemsFor(ids: number[]): Item[] {
    const m = this.api.byId();
    return ids.map((id) => m.get(id)).filter((i): i is Item => !!i);
  }

  when(at: string) { return 'Updated ' + new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }

  async runAdvice() {
    this.loading.set(true);
    try { this.advice.set(await this.api.runShopping()); }
    catch (e) { this.toast.show(errorText(e)); }
    finally { this.loading.set(false); }
  }

  async check(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.checkPreview.set(URL.createObjectURL(file));
    this.verdict.set(null);
    this.checking.set(true);
    try { this.verdict.set(await this.api.evaluatePurchase(file, this.checkCategory, Number(this.checkFormality))); }
    catch (e) { this.toast.show(errorText(e)); }
    finally { this.checking.set(false); }
  }

  async addWish(name: string, category: string, reason: string, priority: string) {
    if (!name.trim()) return;
    const w = await this.api.addWish({ name: name.trim(), category, reason, priority, source: reason ? 'advice' : 'manual' });
    this.wishlist.update((l) => [w, ...l]);
    this.toast.show('Added to wishlist');
  }

  async setWish(w: WishItem, status: WishItem['status']) {
    const u = await this.api.updateWish(w.id, { status });
    this.wishlist.update((l) => l.map((x) => (x.id === w.id ? u : x)));
    if (status === 'bought') this.toast.show('Nice! Add it to your closet with a photo 📸');
  }

  async removeWish(w: WishItem) {
    await this.api.deleteWish(w.id);
    this.wishlist.update((l) => l.filter((x) => x.id !== w.id));
  }
}
