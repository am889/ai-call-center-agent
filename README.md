# SawtDesk AI: voice call center agent in Egyptian Arabic and English

A browser-based AI call center platform. The voice agent answers calls in Egyptian Arabic (Masri) and English, identifies the caller, classifies the call, solves it through workflows and APIs or answers from a knowledge base, opens tickets to the right team, books callbacks, records every call, maps it to a contact reason, and hands off to a human with a full summary.

**Live demo:** https://sawtdesk.vercel.app

![Live call](docs/live-call.png)

## Try it

1. Open the demo and click **Try as demo admin**.
2. On **Live Call**, press the green button and speak (Chrome or Edge), type, or click a test scenario.
3. Change something under **Workflows**, **Knowledge Base** or **Instructions**, then call again. The agent follows the new setup.
4. Switch the agent to **Talk to Ali** to ask about the person who built this.

It runs free with no keys. Add your own Anthropic key in **Settings & Keys** to run calls on Claude, and your own ElevenLabs key to use your voices.

## What a call does

| Step | Tool |
|---|---|
| Identify the caller from caller ID or their mobile number | `lookup_customer` |
| Classify the call (complaint, inquiry, request, callback) and map it to a contact reason | `classify_call` |
| Complaint or request: run the matching workflow, which calls your APIs | `run_workflow` |
| Inquiry: answer only from the knowledge base | `search_knowledge` |
| No workflow, or it failed: ticket to the team that owns the reason, with its SLA | `create_ticket` |
| Callback | `get_callback_slots`, `book_callback` |
| Angry caller, fraud, or a request for a person | `handoff_to_human` |
| Close the call with a summary | `end_call` |

Every call is saved with audio (mic and agent mixed), transcript, tool calls, contact reason, outcome, sentiment and summary.

## The platform

- **Auth:** demo sign-in with Admin, Supervisor and Agent roles; each sees different screens.
- **Live Call:** voice call in the browser, live transcript, agent actions and a human agent desk for handoffs.
- **Workflows:** create, edit, reorder and delete steps: ask the caller, call an API, say a message, open a ticket, offer a callback, hand off.
- **Knowledge Base:** Arabic and English articles, file upload, and a retrieval tester.
- **Instructions:** rules, guardrails and handoff conditions.
- **APIs:** demo CRM, card, transfer and wallet APIs that really respond (`/api/mock/*`), plus custom endpoints.
- **Tone of Voice:** persona, dialect, formality, greetings, words to use and avoid, ElevenLabs voice picker and preview.
- **Contact Reasons & Teams:** two-level reason list, owner team, SLA and keywords.
- **Tickets & Callbacks:** live handoffs, tickets with SLA, booked callbacks.
- **Recordings** and **Reporting:** AI resolution rate, handoffs, handle time, top reasons, call type and language.

![Workflow builder](docs/workflow-builder.png)
![Reporting](docs/reporting.png)

## How it works

- **Agent brain.** The same tool layer (`lib/tools.ts`) is driven by either:
  - `lib/sim.ts`: a free rule-based engine that follows the configured reasons, workflows, knowledge base and tone, so the public demo costs nothing;
  - `lib/claude.ts`: Claude with tool use, when a visitor adds their own Anthropic key (Haiku 5.5 by default for speed, Sonnet 5.5 optional).
- **Voice.** Browser speech recognition (`ar-EG` / `en-US`) for the caller. ElevenLabs text to speech (`/api/tts`, `eleven_flash_v2_5`) for the agent, with the browser voice as a fallback. A `MediaRecorder` captures both sides.
- **Knowledge retrieval.** Bilingual BM25 with Arabic normalisation and light stemming (`lib/kb.ts`). Swappable for a vector database.
- **Data.** Each visitor's workspace lives in their browser (localStorage, recordings in IndexedDB). There is no shared database, so visitors can't affect each other.

## Guardrails

- Never asks for card numbers, CVV, PIN, passwords or OTPs.
- Inquiries are answered only from the knowledge base. If nothing matches, the agent says so and offers a ticket or callback.
- Caller speech is treated as untrusted (prompt-injection safe).
- Account actions only after the caller is identified.
- Fraud: freeze the card first, then hand off.
- Visitor keys are used per request and never stored on the server. The owner's ElevenLabs key has a daily character budget.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional
npm run dev
```

## Environment variables (all optional)

| Variable | Purpose |
|---|---|
| `ELEVENLABS_API_KEY` | Workspace voice for all visitors (daily budget applies) |
| `ELEVENLABS_VOICE_SAHM`, `ELEVENLABS_VOICE_ALI` | Default voice IDs per agent. If empty, the server uses the account voices named "Salma" and "Nour" |
| `ELEVENLABS_MODEL` | Defaults to `eleven_flash_v2_5` |
| `TTS_DAILY_CHAR_LIMIT`, `TTS_DAILY_CHAR_LIMIT_PER_IP` | Budget for the workspace voice (defaults 3000 and 900) |
| `ANTHROPIC_API_KEY` | Not set in the public demo; visitors bring their own |

## Production path

Phone line (Twilio or SIP) in place of the browser mic, streaming speech to text, a real database and auth, your own APIs behind the workflow steps, and vector search for the knowledge base.

---

Sahm Pay is a fictional company and all customer data is made up. Built by Ali Mohamed with Next.js, TypeScript, Claude and ElevenLabs.
