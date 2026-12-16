# Security hardening checklist

This project is a browser-based household budgeting app. This document separates code-level protections from settings that must be verified in the service consoles.

## Server environment variables

Keep all values in Vercel Environment Variables. Never commit them or put them in browser JavaScript.

Required for the AI endpoint:
- `GEMINI_API_KEY` or `AI_GATEWAY_API_KEY`

Recommended for a shared, cross-instance AI rate limit:
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Without both Upstash values, the endpoint uses a best-effort in-memory limit. Serverless instances do not share memory, so this fallback is not a reliable global quota. Once Upstash is configured, Redis failures fail closed with HTTP 503 to avoid uncontrolled provider costs.

## Appwrite Console — manual verification required

Do not assume these settings from frontend code alone.

1. Open the database and the household-data collection.
2. Enable **Document Security** for the collection.
3. Ensure collection-level permissions do not grant public read, create, update, or delete access.
4. Confirm every user's document grants read/update/delete only to `Role.user(the same user ID)`.
5. Use two disposable test accounts. Verify account A cannot read, update, or delete account B's document, even if A knows its document ID.
6. Verify account A can create and sync its own document.
7. Do not use real household or financial data during these tests.

## GitHub repository protections — owner action

Recommended repository settings:
- Protect `main`; require pull requests before merging.
- Require the Security and syntax checks workflow to pass.
- Block force pushes and branch deletion on `main`.
- Enable Dependabot alerts and secret scanning where available.
- Keep credentials in GitHub/Vercel secret stores, never in commits or issue comments.

## Verification still required

A static code review cannot prove runtime isolation or account flows. Before production release, test sign-up, sign-in, sign-out, password recovery, Google OAuth, offline mode, cloud restore, two-account isolation, and the AI endpoint in a staging environment. Do not test with real users' accounts or data.

## Data handling

Exported JSON backups are not encrypted. Treat them as private files and do not share them publicly. Prompts and shopping-list content sent to the AI endpoint are processed by the configured AI provider; avoid sending personal or sensitive information.
