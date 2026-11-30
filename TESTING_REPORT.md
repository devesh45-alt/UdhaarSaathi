# UdhaarSaathi testing and quality audit

**Audit date:** 30 November 2026  
**Project:** local UdhaarSaathi prototype

## Results

- **Automated suite:** `npm test` — **33 tests passed, 0 failed**. Coverage includes auth, ledger, notifications, voice parsing, environment loading, business summaries, and the integrated shopkeeper journey.
- **JavaScript syntax:** `node --check server.js`, `notifications.js`, `public/app.js`, and `public/voice-parser.js` pass.
- **Real account data:** not used by the end-to-end test. It creates a temporary JSON store under the OS temp directory and removes it at test cleanup.
- **Windows app launch:** `Run-UdhaarSaathi.cmd` opened the existing Windows-hosted app in Chrome at `http://127.0.0.1:3000/`. The app presented the already signed-in shop dashboard. The isolated command runner saw `EADDRINUSE` on ports 3000/3100 and cannot inspect the host-owned process; no unknown process was stopped.
- **Docker:** not run; the `docker` command is not installed in this environment.
- **Live browser/UI:** visually inspected the dashboard, customer list, Digital Khata, transactions, reports, reminders, settings, voice assistant, and signed-out login/signup screens. Also checked navigation labels in the accessibility tree. No forms were submitted and no account records were changed during this visual review.
- **Viewport checks:** inspected the available Chrome window at 900×842 and 768×842, plus a zoom-scaled narrow view of about 450 CSS pixels. The mobile bottom navigation appeared and the page did not visibly overflow horizontally. This host cannot provide the requested exact 1440, 1024, 768, 390, and 360 CSS-pixel viewports; 1440/1024/390/360 were not individually verified. Data tables use contained horizontal scrolling on narrow screens.

## End-to-end shopkeeper journey

`test/journey.test.js` exercises the actual app request handler using an isolated temporary store:

1. Register a new shop account and complete onboarding.
2. Add Ramesh with a valid Indian mobile number and notification attestations.
3. Parse “Ramesh ke khate mein 500 rupaye add karo” into a ₹500 credit proposal, save it, and verify the balance.
4. Submit the same transaction request concurrently twice. Both responses now return the same transaction ID and only one ledger entry is stored.
5. Parse “Ramesh ne 200 rupaye wapas kiye,” save the repayment, and verify the resulting ₹300 balance and both ledger entries.
6. Preview a repayment WhatsApp message and generate the fallback `wa.me` URL. The test checks recipient number, decoded message text, shop/customer names, ₹200 received, ₹300 remaining, URL encoding, and `prepared` status.
7. Log out, verify the old session is rejected, log in again, and confirm customer, transactions, balance, and notification draft persist.
8. Reverse a transaction and verify the original stays in the ledger, an offset entry is added, audit metadata is written, and a second reversal is rejected.

The external WhatsApp URL was not opened and no message was sent to a real recipient. With blank provider credentials, this is correctly a prepared draft; a person still needs to tap **Send** in WhatsApp. The Cloud API path has separate simulated provider-acceptance/failure tests, not a live provider test.

## Voice and financial checks

Automated parser tests cover the requested English, Hinglish, Hindi Devanagari, and Marathi-style commands, including credit/repayment separation, Hindi/Marathi number words, balance queries, daily/monthly totals, missing customer or amount, unknown customer suggestions, ambiguous names, and zero/negative/over-limit values. Transaction requests from voice still go through the same confirmation UI before the API write; parsing itself does not write to storage.

Ledger tests verify balances as credits minus repayments, account isolation, request-id deduplication, and audit-preserving reversals. Notification tests cover Indian phone validation, preview content, URL encoding, consent/number gates, duplicate notifications, provider errors/retries, and the rule that the app never labels a prepared or provider-accepted notification as delivered.

## Fixes made during this audit

- Reproduced a concurrent duplicate-submit race: duplicate submissions could return different IDs while one of the records was lost. API request bodies are now read first and write requests are serialized per server instance before loading the latest store state. The concurrent duplicate case is now covered by the journey test.
- The README and `.env.example` described a local `.env` setup that Node did not load. Added a small built-in `.env` reader that does not overwrite shell-provided values, runs before the notification provider module loads, and has a test. No dotenv dependency was added.
- Bound Docker Compose to loopback by default, added an alternate host-port setting and container health check, and added `.dockerignore` so local `.env` and data files are excluded from the Docker build context.
- Updated the three-minute walkthrough to include credit, repayment, profile ledger, WhatsApp draft semantics, and persistence without using real customer data.
- Added a consistent visual token and component layer for navigation, inputs, buttons, tables, cards, dialogs, focus states, page transitions, and reduced-motion behavior. Redesigned the desktop authentication split layout, responsive icon/bottom navigation, an interactive collapsible desktop sidebar, and ledger/book brand mark with a local SVG favicon.
- Corrected the dashboard microphone button sizing so its label no longer spills outside the control. Flattened the voice modal waveform while idle so it only animates while listening. Added explicit accessible names and active-page semantics to navigation controls.

## Not verified here

- Real microphone permission-denied, browser speech-service/network failure, and voice recognition quality require an interactive supported browser and microphone. The manual command path and parser are tested; browser permission/network behavior was not simulated.
- Opening the `wa.me` link in WhatsApp requires a live browser/app and an authorized consenting demo recipient. Only URL generation/encoding was exercised. No live customer message was sent.
- Docker Compose parsing/build/start remains unverified because Docker is unavailable. The Dockerfile and Compose configuration were inspected, not executed.
- The visual pass was representative, not an exhaustive click-through of every form, dropdown, modal, or destructive action. Exact target responsive widths listed above remain unverified. Browser extension overlays obscured portions of some screenshots; these overlays are outside the app UI.

## Run the audit

```sh
npm test
node --check server.js
node --check notifications.js
node --check public/app.js
node --check public/voice-parser.js
```

