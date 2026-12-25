// The one place routes talk to. Picks the configured provider and falls back to
// the rules engine whenever the AI is unavailable or errors, so the app always answers.

import { config } from '../config.js';
import * as rules from './rules.js';
import * as P from './prompts.js';
import { ItemAnalysis, OutfitSuggestions, PurchaseVerdict, ShoppingAdvice, TripPlan } from './schemas.js';

const providers = {
  anthropic: () => import('./anthropic.js'),
  'claude-cli': () => import('./claudeCli.js'),
  llama: () => import('./llama.js'),
};

export function providerInfo() {
  return {
    provider: config.aiProvider,
    ai: config.aiProvider !== 'rules',
    // can the provider look at photos (auto-tagging, "should I buy this?")
    vision: config.aiProvider === 'llama' ? !!config.llama.visionModel : config.aiProvider !== 'rules',
    model: { anthropic: config.model, 'claude-cli': config.cliModel, llama: config.llama.model }[config.aiProvider] ?? null,
  };
}

async function withFallback(aiCall, fallback) {
  const load = providers[config.aiProvider];
  if (!load) return { ...fallback(), source: 'rules' };
  try {
    const { ask } = await load();
    return { ...(await aiCall(ask)), source: 'ai' };
  } catch (e) {
    console.warn(`[stylist] AI failed, using rules: ${e.message}`);
    return { ...fallback(), source: 'rules', warning: `AI unavailable (${e.message}). Showing rule-based suggestions.` };
  }
}

const keepKnown = (ids, known) => [...new Set(ids)].filter((id) => known.has(id));

export function analyzeItem({ imagePath, dominantHex }) {
  return withFallback(
    async (ask) => {
      const r = await ask({ prompt: P.analyzePrompt, schema: ItemAnalysis, imagePath });
      return { ...r, formality: Math.min(5, Math.max(1, r.formality)) };
    },
    () => rules.analyzeItem({ dominantHex }),
  );
}

export function generateOutfits(args) {
  const known = new Set(args.items.filter((i) => !i.in_laundry).map((i) => i.id));
  return withFallback(
    async (ask) => {
      const r = await ask({ prompt: P.outfitsPrompt(args), schema: OutfitSuggestions });
      const outfits = r.outfits
        .map((o) => ({ ...o, item_ids: rules.completeOutfit(keepKnown(o.item_ids, known), args.items, args.weather) }))
        .filter((o) => o.item_ids.length >= 2);
      if (!outfits.length) throw new Error('no usable outfits returned');
      return { outfits };
    },
    () => rules.generateOutfits(args),
  );
}

export function shoppingAdvice(args) {
  const known = new Set(args.items.map((i) => i.id));
  return withFallback(
    async (ask) => {
      const r = await ask({ prompt: P.shoppingPrompt(args), schema: ShoppingAdvice });
      return {
        ...r,
        buy: r.buy.map((b) => ({ ...b, pairs_with_ids: keepKnown(b.pairs_with_ids, known) })),
        declutter: r.declutter.filter((d) => known.has(d.item_id)),
      };
    },
    () => rules.shoppingAdvice(args),
  );
}

export function evaluatePurchase({ imagePath, candidate, items, profile }) {
  const known = new Set(items.map((i) => i.id));
  return withFallback(
    async (ask) => {
      const r = await ask({ prompt: P.purchasePrompt({ items, profile }), schema: PurchaseVerdict, imagePath });
      return {
        ...r,
        similar_item_ids: keepKnown(r.similar_item_ids, known),
        pairs_with_ids: keepKnown(r.pairs_with_ids, known),
      };
    },
    () => rules.evaluatePurchase({ candidate, items }),
  );
}

export function planTrip(args) {
  const known = new Set(args.items.filter((i) => !i.in_laundry).map((i) => i.id));
  return withFallback(
    async (ask) => {
      const r = await ask({ prompt: P.tripPrompt(args), schema: TripPlan });
      return {
        ...r,
        item_ids: keepKnown(r.item_ids, known),
        days: r.days.map((d) => ({ ...d, item_ids: rules.completeOutfit(keepKnown(d.item_ids, known), args.items, args.weather) })),
      };
    },
    () => rules.planTrip({ ...args, items: args.items.filter((i) => !i.in_laundry) }),
  );
}
