import { z } from 'zod';

export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'];
export const PATTERNS = ['solid', 'striped', 'checked', 'floral', 'graphic', 'printed', 'textured', 'other'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const OCCASIONS = ['casual', 'work', 'date', 'party', 'formal', 'sport', 'travel'];

const Color = z.object({
  name: z.string().describe('Plain colour name, e.g. "navy", "off-white", "olive"'),
  hex: z.string().describe('Approximate hex, e.g. "#1f2a44"'),
});

export const ItemAnalysis = z.object({
  name: z.string().describe('Short descriptive name, e.g. "Navy slim chinos"'),
  category: z.enum(CATEGORIES),
  subcategory: z.string().describe('e.g. t-shirt, shirt, jeans, sneakers, blazer'),
  colors: z.array(Color).describe('Main colours, most dominant first (1-3)'),
  pattern: z.enum(PATTERNS),
  material: z.string().describe('Best guess, e.g. cotton, denim, wool, leather'),
  seasons: z.array(z.enum(SEASONS)),
  formality: z.number().int().describe('1 = gym/lounge, 2 = casual, 3 = smart casual, 4 = business, 5 = formal'),
  styles: z.array(z.string()).describe('Style tags, e.g. minimal, streetwear, classic, sporty'),
});

export const OutfitSuggestions = z.object({
  outfits: z.array(z.object({
    name: z.string().describe('Catchy 2-4 word outfit name'),
    item_ids: z.array(z.number().int()).describe('IDs of wardrobe items in this outfit'),
    reasoning: z.string().describe('One or two sentences on why it works'),
    tip: z.string().describe('One styling tip, e.g. how to tuck, roll, accessorise'),
  })),
});

export const ShoppingAdvice = z.object({
  summary: z.string().describe('2-3 sentence read of the wardrobe'),
  buy: z.array(z.object({
    name: z.string(),
    category: z.enum(CATEGORIES),
    reason: z.string(),
    priority: z.enum(['high', 'medium', 'low']),
    pairs_with_ids: z.array(z.number().int()),
  })),
  avoid: z.array(z.object({ what: z.string(), reason: z.string() })),
  declutter: z.array(z.object({ item_id: z.number().int(), reason: z.string() })),
});

export const PurchaseVerdict = z.object({
  item: ItemAnalysis,
  verdict: z.enum(['buy', 'maybe', 'skip']),
  score: z.number().int().describe('0-100 how much value it adds'),
  headline: z.string().describe('One-line verdict'),
  reason: z.string(),
  similar_item_ids: z.array(z.number().int()).describe('Items it duplicates'),
  pairs_with_ids: z.array(z.number().int()).describe('Items it would pair well with'),
  outfit_ideas: z.array(z.string()),
});

export const TripPlan = z.object({
  summary: z.string(),
  item_ids: z.array(z.number().int()).describe('Everything to pack'),
  days: z.array(z.object({
    label: z.string().describe('e.g. "Day 1 - travel"'),
    item_ids: z.array(z.number().int()),
  })),
  extras: z.array(z.string()).describe('Things to bring that are not in the wardrobe (toiletries excluded)'),
  tips: z.array(z.string()),
});
