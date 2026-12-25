// Prompt text shared by every AI provider. Kept stable so the system prompt can be cached.

export const SYSTEM = `You are a personal stylist who knows the user's wardrobe item by item.
You give practical, specific advice: name the exact pieces, explain colour and proportion choices briefly,
and respect the occasion and the weather. Only reference wardrobe item IDs that appear in the inventory you are given.`;

function itemLine(it) {
  const colors = (it.colors ?? []).map((c) => c.name).join('/') || 'unknown colour';
  const worn = it.times_worn ? `worn ${it.times_worn}x, last ${it.last_worn}` : 'never worn';
  return `#${it.id} ${it.category}/${it.subcategory || '-'} "${it.name}" | ${colors} | ${it.pattern} | ${it.material || '-'} | formality ${it.formality} | ${(it.seasons ?? []).join(',')} | ${worn}${it.favorite ? ' | favourite' : ''}${it.in_laundry ? ' | IN LAUNDRY' : ''}`;
}

export function inventory(items) {
  return `Wardrobe inventory (${items.length} items):\n${items.map(itemLine).join('\n')}`;
}

function weatherLine(w) {
  if (!w) return 'Weather: unknown.';
  return `Weather: ${w.description ?? ''} ${Math.round(w.temp)}°C now (min ${Math.round(w.tmin)}°C, max ${Math.round(w.tmax)}°C), ${w.rain_chance ?? 0}% chance of rain.`;
}

function profileLine(p) {
  if (!p) return '';
  const bits = [p.gender && `wears ${p.gender} clothing`, p.style && `style: ${p.style}`, p.budget && `budget: ${p.budget}`, p.notes].filter(Boolean);
  return bits.length ? `About the user: ${bits.join('; ')}.` : '';
}

export const analyzePrompt = `Identify the single clothing item or accessory in this photo and describe it for a wardrobe catalogue.
Ignore the background, hangers, and any person wearing it.`;

export function outfitsPrompt({ items, occasion, weather, count, anchorId, profile }) {
  return `${inventory(items)}

${profileLine(profile)}
${weatherLine(weather)}
Occasion: ${occasion}.
${anchorId ? `Every outfit must include item #${anchorId}.` : ''}
Create ${count} distinct, complete outfits from the inventory (top + bottom or a dress, plus shoes when available; add outerwear if it is cold or rainy; accessories optional).
Skip items marked IN LAUNDRY. Prefer pieces that haven't been worn recently, and vary the pieces across outfits.`;
}

export function shoppingPrompt({ items, profile }) {
  return `${inventory(items)}

${profileLine(profile)}
Today is ${new Date().toDateString()}.
Analyse this wardrobe as a whole:
- buy: up to 6 specific pieces that would unlock the most new outfits (fill gaps, add versatile basics), ranked by priority.
- avoid: things the user should NOT buy more of (duplicates, colours or categories they already have plenty of).
- declutter: items that could go (rarely/never worn for months, duplicates, don't pair with anything). Only if there's a real reason.`;
}

export function purchasePrompt({ items, profile }) {
  return `${inventory(items)}

${profileLine(profile)}
The photo shows something the user is thinking of buying. Identify it, then decide whether it adds real value to THIS wardrobe:
how many existing items it pairs with, whether it duplicates something, and whether it fills a gap. Be honest: say skip if it is redundant.`;
}

export function tripPrompt({ items, days, occasions, weather, destination, profile }) {
  return `${inventory(items)}

${profileLine(profile)}
Trip: ${days} day(s)${destination ? ` to ${destination}` : ''}. Planned occasions: ${occasions.join(', ')}.
${weatherLine(weather)}
Build a minimal capsule to pack (re-wear pieces across days), then assign an outfit to each day using only packed items.
Skip items marked IN LAUNDRY.`;
}
