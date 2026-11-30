# UdhaarSaathi

**Your Digital Khata, Your Trusted Saathi.** A multilingual, voice-first digital ledger prototype for neighbourhood shops and small retailers.

UdhaarSaathi keeps customer credit and repayments in one simple running khata. The interface is mobile-first and supports English, Hindi, and Marathi speech recognition when a compatible browser provides it. Transactions are parsed locally, reviewed by the shopkeeper, and only saved after confirmation.

## Features

- Dashboard for outstanding balances, customers, today's credit and repayments, recent entries, a weekly activity chart, and top debtors.
- Customer creation, search, editing, customer profile, ledger history, and guarded deletion.
- Credit and repayment entry with validation, balance calculation, and confirmation.
- Transaction history with filters and audit-preserving reversals.
- Date-filtered reports, monthly activity, daily business summary, and printable view.
- Hindi, Marathi, Hinglish, and English transaction interpretation, with editable speech transcripts and manual entry fallback.
- Node.js JSON-file persistence with a named Docker volume.
- No third-party account, paid API, npm dependency, or secret required.
- Local prototype account signup/login, salted password hashes, per-account ledgers, session logout, and onboarding.
- Serialized API writes and idempotency keys to guard against duplicate transaction submissions.
- A shared forest-green design system with a collapsible sidebar, responsive bottom navigation, accessible keyboard focus, reduced-motion support, and a custom ledger favicon.

## Run locally

Requires Node.js 20 or newer.

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The server creates `data/store.json` on first run. Optional settings load from `.env` without replacing variables already set in the shell. Copy `.env.example` to `.env` before adding provider credentials; no credentials are needed to start the app.

If port 3000 is already in use, run this in PowerShell:

```powershell
$env:PORT=3100
npm start
```

Then open `http://127.0.0.1:3100`. `DATA_FILE` can point to another JSON file for an isolated local run.

On Windows, you can instead double-click `Run-UdhaarSaathi.cmd`. It reuses the app if it is already running, otherwise starts on port 3000 or falls back to 3100 if that port is occupied, then opens the app in your default browser. The local server binds to `127.0.0.1`; Docker uses `0.0.0.0` inside its container.

Run the included calculation checks with `npm test`.

## Run with Docker

Requires Docker with the Compose plugin.

```sh
docker compose up --build
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Compose persists data in the `udhaar_data` named volume and checks `/api/health/v2`. The default port binding is loopback. Set `HOST_PORT=3100` in `.env` to use another local port. Stop with `Ctrl+C`; run `docker compose down` to remove the container while keeping data. `docker compose down -v` also removes the data volume.

## Deploy on Vercel

Vercel Functions use a read-only application filesystem, so this project switches to Supabase for persistence when deployed. Do not deploy with real account or ledger data until these steps are complete:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor.
2. Import this repository in Vercel and add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the project’s server environment variables. Use the Supabase Project URL and service role key. Do not use a `NEXT_PUBLIC_` variable name, paste the service role key into browser code, or commit it.
3. Deploy, then open `/api/health/v2` on the Vercel URL. Create a new account to confirm signup and ledger writes. Each deployment starts with an empty UdhaarSaathi store; no local account or customer data is uploaded.

The server returns an error instead of falling back to temporary storage when Vercel database settings are missing. Supabase writes use revision checks to prevent concurrent function instances from silently overwriting ledger changes; a conflict asks the user to refresh and retry. Configure WhatsApp or SMS credentials separately as server-side Vercel variables only.

## Data

Every account starts with an empty, isolated ledger. The app does not create sample customers, transactions, balances, or chart activity. Add your own shop profile and customer records to begin. Data lives in a JSON file; the Docker volume preserves it across container restarts. On startup, the old evaluator-only account and its sample records are removed while other account records are retained.

### Local authentication limits

This prototype stores salted scrypt password hashes and hashed session tokens in its local JSON store. It is for evaluation on a trusted machine only. It does not provide production-grade authentication, HTTPS on local HTTP, email verification, password-reset email, rate limiting, or account recovery. Do not expose it to the public internet or enter sensitive customer data. The forgot-password page explains that email recovery is not configured.

## Voice availability

Voice input uses the browser's `SpeechRecognition` or `webkitSpeechRecognition` API with `hi-IN`, `mr-IN`, or `en-IN` selected in the assistant. Availability and language quality depend on the browser and operating system. Browser speech recognition may need internet access and can fail with a browser-service network error; this is outside the app's control. The interface reports microphone, network, and no-speech errors and keeps an editable manual command fallback available. A browser may process recognition with its own speech service and privacy terms; UdhaarSaathi does not store recordings. A local rule-based parser handles common Hindi, Marathi, Roman-script, Devanagari, Hinglish, currency, and Indian number-word patterns. Transaction proposals require shopkeeper confirmation; ambiguous or missing details trigger a follow-up instead of a write. The assistant also supports customer lookup, reminders, navigation, and data-derived summaries. Follow-up context expires after two minutes.

## Customer notifications

Customer records accept Indian mobile numbers in 10-digit or `+91` format. A notification requires both recorded customer consent and a shopkeeper check of the number. These are recorded attestations, not OTP verification. Transaction updates and reminders always show a preview first and require a separate action to send or open WhatsApp. Reminder cadence is a manual planning preference; this prototype has no scheduler or automatic sends.

Without provider credentials, WhatsApp prepares a `wa.me` share link and SMS stays a local preview; neither is reported as sent. To enable backend sends, copy `.env.example` values into a private `.env` file and configure approved templates:

- WhatsApp Cloud API uses `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, and `WHATSAPP_TEMPLATE_LANGUAGE`. The approved template body must accept four text values: customer, event summary, previous balance, and current balance. See [Meta's WhatsApp Business Platform documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/).
- MSG91 uses `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` for its Flow API with an approved DLT template containing `VAR1`–`VAR4` in the same order. See [MSG91's Send SMS API](https://docs.msg91.com/sms/send-sms).

Provider acceptance is stored as **pending**. This prototype has no delivery-status webhook, so it never marks a message delivered. Provider failures are recorded with an error; failed API sends can be reviewed and retried. Credentials are read only by the server and must never be committed.

## Project layout

```text
.
├── Dockerfile
├── .dockerignore
├── docker-compose.yml
├── package.json
├── server.js
├── notifications.js       # opt-in WhatsApp and MSG91 providers
├── public/
│   ├── app.js
│   ├── voice-parser.js  # Local Hindi, Marathi, Hinglish, and English command parser
│   ├── index.html
│   ├── styles.css
│   ├── design-system.css # Shared UI tokens, responsive layout, interaction states
│   └── brand.svg
├── data/                 # generated at runtime; ignored by Git
├── test/
│   ├── auth.test.js
│   ├── journey.test.js
│   ├── ledger.test.js
│   ├── notifications.test.js
│   └── voice-parser.test.js
├── TESTING_REPORT.md
├── DEMO_SCRIPT.md
└── PITCH_DECK_CONTENT.md
```

## Implementation

- Node.js built-in HTTP server, filesystem, and crypto modules.
- Plain JavaScript, semantic HTML, and responsive CSS; no frontend build step.
- Local JSON or Vercel Supabase persistence, per-account REST-style API authorization, server-side validation, salted password hashing, and reversal audit records.
- Speech recognition and speech synthesis are optional browser capabilities.

## GitHub publishing

From this directory, initialize and publish the repository:

```sh
git init
git add .
git commit -m "Build UdhaarSaathi prototype"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/udhaarsaathi.git
git push -u origin main
```

Create the empty public repository on GitHub first and replace `YOUR-USERNAME` with your account name. Do not commit `.env`, live shop data, or customer data. The runtime `data/` directory is ignored.

## Limitations

- The command parser is a lightweight prototype, not a trained language model. Speech input needs browser support and may vary by locale/device.
- JSON-file persistence is suitable for a single-user demo, not concurrent production workloads.
- Authentication is local prototype authentication. Email verification, password reset, rate limiting, and account recovery are not implemented.
- No remote synchronization, scheduled reminders, or financial integrations are included. Without WhatsApp provider credentials, the app prepares a draft that the user must send from WhatsApp.
- Browser speech recognition and responsive visual behavior vary by browser/device; see `TESTING_REPORT.md` for checks unavailable in this environment.
