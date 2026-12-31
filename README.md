# Wardrobe: an AI stylist for your own clothes

[![CI](https://github.com/RMXofficial/wardrobe/actions/workflows/ci.yml/badge.svg)](https://github.com/RMXofficial/wardrobe/actions/workflows/ci.yml)

> **Note:** a personal portfolio project, not a commercial product. The screenshots use demo data.

A mobile-first web app. You photograph your clothes, and it organises them, suggests outfits for the weather and occasion, advises what to buy or skip, and packs a capsule for a trip. It works without any AI key thanks to a built-in rules engine, and can use Claude or a Llama model when configured.

<p>
  <img src="docs/screenshots/today.png" width="24%" alt="Today: weather and outfit suggestions">
  <img src="docs/screenshots/closet.png" width="24%" alt="Closet grid">
  <img src="docs/screenshots/outfits.png" width="24%" alt="Saved outfits">
  <img src="docs/screenshots/insights.png" width="24%" alt="Wardrobe insights">
</p>

*Screenshots use generated placeholder garments and run on the rules engine.*

## Features

- **Closet:** bulk photo upload, automatic main-colour detection, filters, search, favourites, laundry state
- **Outfits:** suggestions for an occasion and the current weather, saved outfits, manual builder
- **Shopping:** wardrobe gap analysis, "Should I buy this?" photo check, wishlist
- **Trip packer:** capsule list and day-by-day outfits using the destination forecast
- **Insights:** palette, utilisation, cost per wear, wear history
- **Accounts:** email and password sign-up, data and photos scoped per user
- **PWA:** installable, with dark mode
- **AI (optional):** photo tagging, outfit reasoning, shopping and trip advice as validated structured output

## Stack

| Layer | Technology |
| --- | --- |
| Client | Angular 22 (standalone components, signals), service worker |
| API | Node.js, Express 5, Multer |
| Data | SQLite through `node:sqlite`, photos on disk, processed with `sharp` |
| AI | Anthropic SDK or any OpenAI-compatible Llama endpoint; Zod schemas |
| Weather | [Open-Meteo](https://open-meteo.com) (no key) |

## Architecture

```mermaid
flowchart LR
  UI[Angular PWA] -->|REST, session cookie| API[Express API]
  API --> DB[(SQLite)]
  API --> FS[(Photo storage)]
  API --> W[Open-Meteo]
  API --> S[Stylist service]
  S -->|configured provider| AI[Claude / Llama / Claude CLI]
  S -->|no provider or AI error| R[Rules engine]
  AI -->|schema-validated JSON| G[Guardrails]
```

## Quick start

Requires Node.js 24.15+ or 26 (Angular 22 also supports 22.22.3+).

```bash
npm run setup   # install server and client
npm start       # build the client, serve everything on http://localhost:3300
```

No configuration is needed; without a key the rules engine is used. To enable AI:

```bash
cp server/.env.example server/.env
# then set ANTHROPIC_API_KEY, or LLAMA_BASE_URL (and LLAMA_API_KEY if required)
```

For development with live reload, run `npm run dev:server` and `npm run dev:client`, then open http://localhost:4200.

```bash
npm test        # server tests: rules engine and AI fallback (run npm run setup first)
```

## Design decisions

- **AI is optional and replaceable.** Routes talk to one stylist service. Providers share the same prompts and schemas, and any failure falls back to deterministic rules with a visible notice.
- **Model output is not trusted.** Responses are parsed against Zod schemas, unknown item IDs are filtered out, and missing shoes or outerwear are added to suggested outfits.
- **Few moving parts.** SQLite and a data folder, with one Node process serving both the API and the built client.
- **Privacy by ownership.** Every query is scoped to the signed-in user and photos are served only to their owner.
- **Basic account security.** scrypt password hashes, hashed session tokens in httpOnly cookies, and throttling of failed sign-in and sign-up attempts.
- **Uploads stay responsive.** Items appear immediately and AI tagging runs in a background queue.

## Limitations

- Built for small, self-hosted use: a single process, with the tagging queue and login throttle held in memory.
- No email verification or password reset.
- Sign-up is open by default and AI requests are not rate limited. With a paid API key on a public server, set `REGISTRATION=closed` after creating your accounts.
- The server listens on all interfaces by default (handy for testing on a phone). Set `HOST=127.0.0.1` to restrict it, and use HTTPS behind a reverse proxy in production.
- Input validation is incomplete on some endpoints (for example wishlist updates and weather coordinates).
- Tests do not cover the HTTP routes or the client; CI only smoke-tests that the server starts and serves the built app.
- Photo colour detection assumes the garment is centred against a contrasting background.
- The `claude-cli` provider is for local experiments only.

## License

[MIT](LICENSE)
