# Instagram AI Lead Intelligence System

Production-oriented Node.js pipeline that uses Playwright to collect Instagram prospect signals, scores and enriches each lead, and writes structured rows to Google Sheets.

## What It Does

- Logs into Instagram with Playwright storage state.
- Searches Instagram by configured keywords or visits explicit target profiles.
- Extracts profile, bio, links, follower/following counts, and recent post captions.
- Scores leads with deterministic rules and optional OpenAI enrichment.
- Deduplicates processed profiles locally.
- Appends qualified leads to Google Sheets.
- Includes rate limits, random delays, resumable state, structured logs, and a doctor command.

Use this only with accounts and data access you are authorized to use. Keep delays conservative and comply with Instagram, privacy, and anti-spam rules in your jurisdiction.

## Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env
```

Fill `.env`, then authenticate Instagram:

```bash
npm run auth:instagram
```

For Google Sheets, create a Google Cloud service account, enable the Google Sheets API, share the destination spreadsheet with the service-account email, then set:

```env
GOOGLE_SHEET_ID=...
GOOGLE_SERVICE_ACCOUNT_EMAIL=...
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

Alternatively set `GOOGLE_APPLICATION_CREDENTIALS` to a service-account JSON path.

## Run

```bash
npm run doctor
npm run run
```

Dry-run with sample data and no browser/API calls:

```bash
npm run run:demo
```

## Google Sheet Columns

The system creates headers automatically:

`Run ID`, `Collected At`, `Username`, `Profile URL`, `Full Name`, `Bio`, `External URL`, `Followers`, `Following`, `Posts`, `Category`, `Lead Score`, `Fit`, `Reason`, `Pain Points`, `Suggested Opener`, `Recent Captions`, `Source Query`

## Configuration

- `IG_SEARCH_QUERIES`: comma-separated Instagram searches.
- `IG_TARGET_PROFILES`: comma-separated usernames or profile URLs. These are processed directly.
- `IG_MAX_PROFILES_PER_QUERY`: cap per query.
- `IG_MAX_POSTS_PER_PROFILE`: recent captions to inspect per profile.
- `MIN_LEAD_SCORE`: only leads at or above this score are written.
- `QUALIFYING_KEYWORDS`: positive signals in bio/captions.
- `DISQUALIFYING_KEYWORDS`: negative signals.
- `OPENAI_API_KEY`: optional. Adds richer fit, pain-point, and opener analysis.

## Operational Notes

- Authentication state is stored in `.auth/instagram.json`.
- Deduplication state is stored in `data/state.json`.
- Keep a human-scale cadence. Large-scale scraping or unsolicited outreach can violate platform rules and laws.
- Run from a server with stable IP/session characteristics; frequent environment changes can trigger checkpoints.

## Commands

```bash
npm run auth:instagram  # interactive login and storage-state save
npm run doctor          # validates env and external access where possible
npm run run             # production pipeline
npm run run:demo        # offline demo pipeline
```
