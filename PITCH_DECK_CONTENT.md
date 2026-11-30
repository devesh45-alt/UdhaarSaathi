# UdhaarSaathi — Pitch deck content

## 1. The problem

India's neighbourhood retailers build customer relationships through udhaar. Paper ledgers are familiar, but finding a balance, reconciling repayments, and reviewing the day takes time and creates room for arithmetic or transcription errors. Generic accounting tools can be too complex for a quick counter-side entry.

## 2. The solution

UdhaarSaathi is a digital khata that keeps the shopkeeper's familiar workflow front and centre. Add a customer, record credit or repayment, and see the running balance update. When a compatible browser supports it, a shopkeeper can say a common transaction in Hindi, Marathi, or English, inspect the interpretation, and confirm it before it reaches the ledger.

**Tagline:** Your Digital Khata, Your Trusted Saathi.

## 3. Who it serves and potential reach

The initial user is an owner-operated kirana or small neighbourhood retailer who tracks customer credit, often while serving people at the counter. The product is designed for small screens, short interactions, local language preference, and incremental adoption alongside familiar shop practices. India's large base of small retailers makes the addressable opportunity substantial; market sizing should be validated with current government and industry sources before an investment or launch decision.

## 4. Product walkthrough

1. Dashboard gives a quick view of total outstanding, customers, and today's movement.
2. Customer profile keeps credit, repayments, and a dated history together.
3. Voice flow recognizes a phrase when the browser supports speech recognition, shows its interpretation, and requires confirmation.
4. Reversals add an opposite entry and keep the original record for an audit trail.
5. Daily hisaab summarizes activity and pending customers.

## 5. Technology and failure handling

The prototype runs on a small Node.js built-in HTTP server, a responsive browser UI, and a JSON data file. It has no paid API dependency or secret key. Browser speech recognition is optional and varies by device, browser, language, and connection. If unavailable or unclear, the app reports the issue and supports manual entry. Server-side validation checks customer references, positive amounts, transaction types, and repayment limits. Docker Compose persists the data directory in a named volume.

## 6. Trust, privacy, and scope

Every new transaction requires confirmation; reversals preserve the original record. This hackathon prototype is single-shop and intended for demonstration. Before real-world use it needs authentication, access controls, encrypted backups, production-grade database concurrency, data export and deletion controls, privacy review, and field testing with shopkeepers. No voice recording is stored by the app.

## 7. Launch strategy and customer acquisition

- Start with a small field pilot among local shopkeepers, observing checkout-time entry and end-of-day review.
- Onboard through local merchant associations, distributor relationships, and trusted referrals.
- Offer a simple assisted setup: shop profile, first customer list, and a short in-language walkthrough.
- Measure weekly active shops, successful entries per shop, balance corrections, repeat usage, and time to record a transaction.
- Expand language and device coverage based on pilot feedback; keep manual entry reliable at every stage.

## 8. Roadmap

**Next:** export/backup, richer Marathi/Hindi phrase parsing, receipt sharing with consent, and improved offline support.

**Later:** secure multi-device sync, roles for shop staff, production database and recovery, and carefully tested reminder workflows.
