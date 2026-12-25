// Open-Meteo: free, no API key. https://open-meteo.com

const CODES = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
  51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
  95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm',
};

const cache = new Map();

export async function getWeather(lat, lon) {
  const key = `${(+lat).toFixed(2)},${(+lon).toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.data;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7';
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const j = await res.json();
  const days = j.daily.time.map((date, i) => ({
    date, tmax: j.daily.temperature_2m_max[i], tmin: j.daily.temperature_2m_min[i], rain_chance: j.daily.precipitation_probability_max[i],
  }));
  const data = {
    temp: j.current.temperature_2m,
    description: CODES[j.current.weather_code] ?? '',
    tmin: days[0].tmin, tmax: days[0].tmax, rain_chance: days[0].rain_chance,
    days,
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}

/** Up to 6 places matching a (partial) city name, for the city picker. */
export async function searchCities(q) {
  if (q.trim().length < 2) return [];
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(q.trim())}`, { signal: AbortSignal.timeout(8000) });
  const j = await res.json();
  return (j.results ?? []).map((r) => ({
    lat: r.latitude, lon: r.longitude,
    name: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(', '),
    label: [r.name, r.country].filter(Boolean).join(', '),
  }));
}

export async function geocode(name) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000) });
  const j = await res.json();
  const r = j.results?.[0];
  return r ? { lat: r.latitude, lon: r.longitude, label: [r.name, r.country].filter(Boolean).join(', ') } : null;
}

/** Average weather over the forecast window, for trip planning. */
export function summarise(w, days) {
  const span = w.days.slice(0, Math.max(1, Math.min(days, w.days.length)));
  const tmax = Math.max(...span.map((d) => d.tmax));
  const tmin = Math.min(...span.map((d) => d.tmin));
  return { temp: (tmax + tmin) / 2, tmin, tmax, rain_chance: Math.max(...span.map((d) => d.rain_chance ?? 0)), description: '' };
}
