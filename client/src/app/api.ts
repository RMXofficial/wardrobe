import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'] as const;
export const PATTERNS = ['solid', 'striped', 'checked', 'floral', 'graphic', 'printed', 'textured', 'other'] as const;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export const OCCASIONS = ['casual', 'work', 'date', 'party', 'formal', 'sport', 'travel'] as const;
export type Category = (typeof CATEGORIES)[number];
export type Occasion = (typeof OCCASIONS)[number];

export const CATEGORY_ICON: Record<string, string> = {
  top: '👕', bottom: '👖', dress: '👗', outerwear: '🧥', shoes: '👟', bag: '👜', accessory: '🧢',
};
export const OCCASION_ICON: Record<string, string> = {
  casual: '☕', work: '💼', date: '🍷', party: '🎉', formal: '🎩', sport: '🏃', travel: '✈️',
};

export interface Color { name: string; hex: string }

export interface Item {
  id: number;
  image: string;
  thumb: string;
  name: string;
  category: Category;
  subcategory: string;
  colors: Color[];
  pattern: string;
  material: string;
  seasons: string[];
  formality: number;
  styles: string[];
  brand: string;
  price: number | null;
  notes: string;
  favorite: boolean;
  status: 'active' | 'archived';
  in_laundry: boolean;
  ai_tagged: boolean | number;
  created_at: string;
  times_worn: number;
  last_worn: string | null;
}

export interface Suggestion { name: string; item_ids: number[]; reasoning: string; tip: string }
export interface Outfit extends Suggestion { id: number; occasion: string; source: string; favorite: boolean; created_at: string }

export interface Weather {
  temp: number; description: string; tmin: number; tmax: number; rain_chance: number;
  days?: { date: string; tmax: number; tmin: number; rain_chance: number }[];
}

export interface AiMeta { source: 'ai' | 'rules'; warning?: string }

export interface ShoppingAdvice extends AiMeta {
  summary: string;
  buy: { name: string; category: string; reason: string; priority: 'high' | 'medium' | 'low'; pairs_with_ids: number[] }[];
  avoid: { what: string; reason: string }[];
  declutter: { item_id: number; reason: string }[];
  at: string;
}

export interface PurchaseVerdict extends AiMeta {
  item: Partial<Item>;
  verdict: 'buy' | 'maybe' | 'skip';
  score: number;
  headline: string;
  reason: string;
  similar_item_ids: number[];
  pairs_with_ids: number[];
  outfit_ideas: string[];
}

export interface TripPlan extends AiMeta {
  summary: string;
  item_ids: number[];
  days: { label: string; item_ids: number[] }[];
  extras: string[];
  tips: string[];
  weather: Weather | null;
  destination: string | null;
}

export interface City { lat: number; lon: number; name: string; region: string; label: string }

export interface WishItem { id: number; name: string; category: string; reason: string; priority: string; price: number | null; status: 'want' | 'bought' | 'skipped'; source: string }
export interface WearLog { id: number; date: string; outfit_id: number | null; item_ids: number[]; note: string }

export interface Profile {
  gender?: string; style?: string; budget?: string; notes?: string;
  lat?: number; lon?: number; city?: string; autoLaundry?: boolean; currency?: string;
}

export interface Stats {
  total: number;
  byCategory: Record<string, number>;
  colors: { hex: string; name: string; count: number }[];
  totalValue: number;
  costPerWear: { id: number; name: string; thumb: string; price: number; times_worn: number; cpw: number }[];
  mostWorn: Item[];
  neverWorn: Item[];
  utilisation: number;
  streak: number;
  outfits: number;
  inLaundry: number;
}

export interface Health { ok: boolean; ai: { provider: string; ai: boolean; vision: boolean; model: string | null } }
export interface User { id: number; email: string; name: string }

/** Thin typed wrapper over the REST API plus a shared, signal-based cache of wardrobe items. */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  readonly items = signal<Item[]>([]);
  readonly itemsLoaded = signal(false);
  readonly byId = computed(() => new Map(this.items().map((i) => [i.id, i])));
  readonly health = signal<Health | null>(null);
  readonly taggingPending = signal(0);
  /** undefined = not checked yet, null = logged out */
  readonly user = signal<User | null | undefined>(undefined);

  async loadMe() {
    this.user.set(await this.get<User | null>('/api/auth/me').catch(() => null));
    return this.user();
  }
  async login(email: string, password: string) {
    this.user.set(await this.post<User>('/api/auth/login', { email, password }));
    await this.afterLogin();
  }
  async register(name: string, email: string, password: string) {
    this.user.set(await this.post<User>('/api/auth/register', { name, email, password }));
    await this.afterLogin();
  }
  async logout() {
    await this.post('/api/auth/logout', {});
    this.signedOut();
  }
  changePassword(current: string, next: string) { return this.post('/api/auth/password', { current, next }); }

  async afterLogin() {
    this.itemsLoaded.set(false);
    await Promise.all([this.loadItems(), this.loadHealth()]);
    this.watchTagging();
  }
  /** Forget everything cached for the previous user. */
  signedOut() {
    this.user.set(null);
    this.items.set([]);
    this.itemsLoaded.set(false);
  }

  private get<T>(url: string) { return firstValueFrom(this.http.get<T>(url)); }
  private post<T>(url: string, body: unknown) { return firstValueFrom(this.http.post<T>(url, body)); }
  private patch<T>(url: string, body: unknown) { return firstValueFrom(this.http.patch<T>(url, body)); }
  private del(url: string) { return firstValueFrom(this.http.delete(url)); }

  img(file: string) { return `/uploads/${file}`; }

  async loadHealth() { this.health.set(await this.get<Health>('/api/health')); }

  async loadItems() {
    this.items.set(await this.get<Item[]>('/api/items'));
    this.itemsLoaded.set(true);
  }

  async uploadItems(files: File[], category?: string) {
    const form = new FormData();
    for (const f of files) form.append('photos', f);
    if (category) form.append('category', category);
    const created = await this.post<Item[]>('/api/items', form);
    this.items.update((list) => [...created, ...list]);
    this.watchTagging();
    return created;
  }

  private tagTimer: ReturnType<typeof setTimeout> | null = null;
  /** Poll while the server tags new photos with AI, then refresh items once. */
  watchTagging() {
    if (this.tagTimer) return;
    const tick = async () => {
      const { pending } = await this.get<{ pending: number }>('/api/items/tagging');
      const was = this.taggingPending();
      this.taggingPending.set(pending);
      if (pending > 0 || was > 0) await this.loadItems();
      this.tagTimer = pending > 0 ? setTimeout(tick, 2500) : null;
    };
    this.tagTimer = setTimeout(tick, 1200);
  }

  async updateItem(id: number, patch: Partial<Item>) {
    const updated = await this.patch<Item>(`/api/items/${id}`, patch);
    this.items.update((list) => list.map((i) => (i.id === id ? updated : i)));
    return updated;
  }

  async retagItem(id: number) {
    const updated = await this.post<Item>(`/api/items/${id}/retag`, {});
    this.items.update((list) => list.map((i) => (i.id === id ? updated : i)));
    return updated;
  }

  async deleteItem(id: number) {
    await this.del(`/api/items/${id}`);
    this.items.update((list) => list.filter((i) => i.id !== id));
  }

  generateOutfits(body: { occasion: string; count?: number; anchorId?: number | null; lat?: number; lon?: number }) {
    return this.post<{ outfits: Suggestion[]; weather: Weather | null } & AiMeta>('/api/outfits/generate', body);
  }
  outfits() { return this.get<Outfit[]>('/api/outfits'); }
  saveOutfit(o: Partial<Outfit>) { return this.post<Outfit>('/api/outfits', o); }
  updateOutfit(id: number, patch: Partial<Outfit>) { return this.patch<Outfit>(`/api/outfits/${id}`, patch); }
  deleteOutfit(id: number) { return this.del(`/api/outfits/${id}`); }

  wearLog(from?: string, to?: string) {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return this.get<WearLog[]>(`/api/wear?${q}`);
  }
  async logWear(item_ids: number[], outfit_id: number | null = null, date?: string) {
    const log = await this.post<WearLog>('/api/wear', { item_ids, outfit_id, date: date ?? today() });
    await this.loadItems();
    return log;
  }
  async deleteWear(id: number) { await this.del(`/api/wear/${id}`); await this.loadItems(); }

  lastShopping() { return this.get<ShoppingAdvice | null>('/api/advice/shopping'); }
  runShopping() { return this.post<ShoppingAdvice>('/api/advice/shopping', {}); }
  evaluatePurchase(photo: File, category: string, formality: number) {
    const form = new FormData();
    form.append('photo', photo);
    form.append('category', category);
    form.append('formality', String(formality));
    return this.post<PurchaseVerdict>('/api/advice/purchase', form);
  }
  planTrip(body: { days: number; destination: string; occasions: string[] }) { return this.post<TripPlan>('/api/advice/trip', body); }

  wishlist() { return this.get<WishItem[]>('/api/wishlist'); }
  addWish(w: Partial<WishItem>) { return this.post<WishItem>('/api/wishlist', w); }
  updateWish(id: number, patch: Partial<WishItem>) { return this.patch<WishItem>(`/api/wishlist/${id}`, patch); }
  deleteWish(id: number) { return this.del(`/api/wishlist/${id}`); }

  stats() { return this.get<Stats>('/api/stats'); }
  profile() { return this.get<Profile>('/api/profile'); }
  saveProfile(p: Profile) { return firstValueFrom(this.http.put<Profile>('/api/profile', p)); }
  weather(lat?: number, lon?: number) {
    return this.get<Weather | null>(lat != null ? `/api/weather?lat=${lat}&lon=${lon}` : '/api/weather');
  }
  searchCities(q: string) { return this.get<City[]>(`/api/weather/cities?q=${encodeURIComponent(q)}`); }
  /** Save the chosen city on the profile and return the fresh weather for it. */
  async setCity(c: City) {
    const profile = await this.profile();
    await this.saveProfile({ ...profile, lat: c.lat, lon: c.lon, city: c.label });
    return this.weather();
  }
  geocode(q: string) { return this.get<{ lat: number; lon: number; label: string } | null>(`/api/weather/geocode?q=${encodeURIComponent(q)}`); }
}

export function errorText(e: unknown): string {
  const err = e as { error?: { error?: string }; message?: string };
  return err?.error?.error ?? err?.message ?? 'Something went wrong';
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
