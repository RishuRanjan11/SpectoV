# WebMorph — Stripe Sandbox Investigation Dashboard

WebMorph is a local-first transaction investigation workspace. Stripe Sandbox is its only transaction source. The backend fetches real Stripe test-mode PaymentIntents, Charges, Refunds, and related Events directly from Stripe and holds a rolling snapshot in memory. Live Stripe keys are rejected. The dashboard API is read-only; an optional, explicitly confirmed seed script can create test-mode payments.

## Run locally

Requirements: Node.js 20+, npm, and a dedicated Stripe Sandbox test key.

1. Install dependencies from the repository root:

   ```powershell
   npm install
   ```

2. Configure the backend environment:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   Set `STRIPE_SECRET_KEY` to a dedicated `sk_test_...` or restricted `rk_test_...` key with read access to PaymentIntents, Charges, Refunds, and Events. Keep the key in `backend\.env`; never put it in the frontend or expose it through a `VITE_` variable.

   Set `GEMINI_API_KEY` in the same file for natural-language request interpretation. The key is used only by the backend; `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash-lite`.

3. Start the API and frontend in separate terminals:

   ```powershell
   npm run dev:api
   npm run dev
   ```

   Open the Vite URL shown by the frontend. The backend fetches Stripe data on startup and refreshes it every five minutes. Use **Refresh Data** to request a refresh immediately.

No database is required. The latest Stripe snapshot is kept only in backend memory and is lost when the backend stops. If Stripe or the network is unavailable, data fetched earlier during the current run remains visible with a stale-data notice. If no Stripe records have been loaded, WebMorph shows an empty state; it does not generate or substitute sample transactions.

## Deployment

Deploy the backend as a Node.js 20+ service with `npm run start --workspace @webmorph/backend`. Set `NODE_ENV=production`, the host-provided `PORT`, `FRONTEND_URL` to the frontend's exact HTTPS origin, a dedicated Stripe test/restricted key, and `GEMINI_API_KEY`. `GEMINI_MODEL` is optional. The backend rejects a missing or invalid production frontend origin.

For a single Render Web Service serving both the app and API, set the Root Directory to the repository root, Build Command to `npm ci && npm run build --workspace frontend`, and Start Command to `npm run start --workspace @webmorph/backend`. Set `NODE_ENV=production`, `FRONTEND_URL` to the service's exact HTTPS origin, `STRIPE_SECRET_KEY`, and `GEMINI_API_KEY`; Render supplies `PORT`. Leave `VITE_API_URL` unset so the frontend sends API requests to the same origin. In production, the backend serves the built `frontend\dist` app and its client-side routes.

For separate frontend/API hosts, serve `frontend\dist` as a static single-page app with history fallback enabled and set `VITE_API_URL` to the public HTTPS API origin when building. For a same-origin deployment with a separate frontend host, leave it empty and configure the frontend host or reverse proxy to forward `/api` to the backend. `FRONTEND_URL` must match the browser-visible frontend origin exactly. Never put Stripe or Gemini secrets in frontend variables.

The API is intentionally unauthenticated and accepts only Stripe test-mode data; deploy it only for sandbox/demo use, not for real payment or customer data. The memory snapshot is lost on restart, and Stripe's Events API exposes only its most recent 30 days. If deployed behind a reverse proxy, configure `TRUST_PROXY_HOPS` to the exact trusted proxy count and prevent direct untrusted access to the backend.

## Data behavior

- The initial request paginates through all PaymentIntents, Charges, and Refunds available to the Stripe key. Stripe Events are fetched from the provider's available event-retention window.
- Subsequent refreshes use the last successful synchronization timestamp with a short overlap to avoid missing boundary records. Payment, charge, and refund update events refresh corresponding in-memory objects.
- The in-memory snapshot is keyed by original Stripe IDs, preserving provider timestamps, amounts, currencies, statuses, and failure details for display. It is not persisted between backend runs.
- Repeated refreshes update existing in-memory objects rather than duplicating them. Concurrent refresh requests share one active sync.
- The dashboard presents payment intents and standalone charges as transactions. Amounts and created timestamps are derived from Stripe values; no dates or payment outcomes are generated. Investigation notes and resolution state remain in this browser's `sessionStorage`.
- Stripe timestamps remain unchanged in the API. Dashboard timestamps, date filters, daily revenue, and date groupings use India Standard Time (`Asia/Kolkata`, IST); date-only API filters are interpreted as IST calendar days.
- Initial Event history is limited by Stripe's event retention. PaymentIntent, Charge, and Refund history is paginated without an artificial record-count limit or creation-date cutoff.
- To generate optional Stripe Sandbox test records, configure a dedicated test key in `backend\.env`, open a terminal in `backend`, and run `node scripts/seedStripe.js --confirm-test --count=50`. `--count` is the exact number of payments to create (1–500) and defaults to 500. Each payment independently has a 50% chance of success, 25% chance of failure, 15% chance of remaining pending, and 10% chance of being refunded. Amounts, card brands, and test failure scenarios are randomized. This CLI seeder creates card payments only; real Apple Pay, Google Pay, and Link transactions need a client-side wallet flow and are not fabricated here. Run the command manually every 30 minutes if desired; it does not schedule itself. Stripe timestamps reflect actual creation times and are never backdated.

## Features

- Gemini interprets free-form transaction questions into a validated intent, filters, date range, sorting, grouping, and analytical requirements. The backend sends only the user's request to Gemini; it does not send transaction records or execute model-generated queries.
- Natural-language requests are limited to 500 characters; transaction search matches both WebMorph transaction IDs and Stripe provider IDs.
- Ambiguous, unrelated, unsupported-currency, and API-failure responses are surfaced without replacing the current dashboard. A request such as “today's payment” is interpreted using the current India Standard Time date.
- The reusable component registry and scoring algorithm generate task-specific layouts. Users can reorder, pin, hide, restore, and reset widgets.
- Layout order, pinned/hidden widgets, and density choices are saved per validated intent, status scope, grouping, and urgency. Density is configurable in the layout inspector; explicit choices override automatic density.
- Transaction investigation displays recorded Stripe errors, associated provider events, and browser-local resolution notes.
- Dashboard preferences persist in `localStorage`; the theme follows the device setting until manually changed, then remembers the choice. Investigation history is isolated to the current browser session. **Reset Demo** clears browser-local preferences and investigation state.
- The comparison trial remains optional and measures actual elapsed time, navigation actions, and the user's completion choice.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | API, Stripe configuration, and in-memory snapshot status |
| GET | `/api/transactions` | List Stripe transactions from the current in-memory snapshot; supports validated filters |
| GET | `/api/transactions/summary` | Current transaction counts and failure groups |
| GET | `/api/transactions/:id` | Transaction details from the current snapshot |
| GET | `/api/transactions/:id/events` | Related Stripe events in the current snapshot |
| POST | `/api/transactions/sync` | Refresh the in-memory snapshot from Stripe Sandbox |
| POST | `/api/intent/interpret` | Interpret a transaction request using the server-side Gemini API key |

The public API never creates, confirms, refunds, or modifies Stripe payments. Requests are rate-limited. Transaction filters are allow-listed and validated; invalid or unknown query fields return `400`.

## Build

```powershell
npm test
npm run build
```

Live synchronization requires a dedicated Stripe Sandbox key; natural-language interpretation requires a Gemini API key. Running the optional seeder requires a dedicated test key and `--confirm-test`.

Official references: [Stripe testing](https://docs.stripe.com/testing), [PaymentIntents API](https://docs.stripe.com/api/payment_intents), [Charges API](https://docs.stripe.com/api/charges), [Refunds API](https://docs.stripe.com/api/refunds), and [Events API](https://docs.stripe.com/api/events).
