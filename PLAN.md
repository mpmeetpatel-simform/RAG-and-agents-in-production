# RAG and agents: basics → production (plan)

> Learn RAG and agents from zero, step by step, all **local and free** (except ChatGPT's answers).
> Rule #1: **keep it simple.** One runtime (Node.js), one package.json, one compose file, plain `.ts` files you run one by one.

The course has **seven chapters**, and it is finished at seven. The story they tell is in [STORY.md](STORY.md).

---

## Stack

| What | Tool |
|---|---|
| Runtime, tests, env, server, Postgres client, Redis client | **Node.js** (runs `.ts` files as they are; `postgres` and `ioredis` clients, Vitest for tests, `.env` loaded by `lib/env.ts`) |
| LLM, embeddings and agent code | Vercel AI SDK (`ai`, `@ai-sdk/openai-compatible`): `streamText` with tools, `stopWhen` for the loop |
| Embedding model | Qwen3-Embedding-4B (2,560 numbers, the only embedder), served by `llama-server` on :8082 |
| Small model for chapter 2 | Qwen3-0.6B on `llama-server` :8084: shows the next word and its probability |
| Chat model | your ChatGPT account(s) through the aisubs npm package, in-process (no server), rotating accounts when one hits a limit |
| Vector database | Qdrant (chapters 3–5), then PostgreSQL 19 + pgvector (`pgvector/pgvector:pg19`, from chapter 5), both in Podman |
| Queue | BullMQ + Redis, in Podman (chapter 4), using ioredis |
| Web search | TinyFish (chapter 6's web agent), a free key saved on the Setup page |
| Scanned PDFs | Docling, in Podman: OCR for the one scanned file |
| Each chapter's data | Kept apart, named by chapter id (`lib/space.ts`): Qdrant collections `ch03`, `ch04`, `ch05`; Redis keys `ch04:…`; Postgres schemas `ch05`, `ch06`, `ch07`; files in `data/large/ch04/`, `data/large/ch05/`. Reset one chapter without touching another |
| UI | core-loop's look, rebuilt in plain CSS + React 19 + lucide, served by Node's HTTP server + Vite on :4000 (no Tailwind) |

Why not LM Studio for the models: its engine crashed on this machine, so `llama-server` runs the GGUF files LM Studio downloaded.
The formats SimAI reads: pdf, docx, html, md, txt, csv, xlsx.

No ORM, no web framework, no monorepo. Raw SQL. Original files stay in `data/` and are served by the app server.

---

## Repo

```
RAG-and-agents-in-production/
├── README.md            # how to start + course map
├── PLAN.md              # this file
├── STORY.md             # the story every chapter follows
├── SCOREBOARD.md        # search quality, one row per run (written by the steps and the app)
├── package.json         # one package.json for everything
├── .env                 # model names, URLs (lib/env.ts loads it)
├── compose.yaml         # qdrant, postgres, redis, docling
│
├── data/
│   ├── corpus.ts        # the source of every document; `node data/make-data.ts` writes them
│   ├── docs/            # simform/ (60 files), drive/ (ch 5), engineering/ + peoplehub/ (ch 6), departments/ (ch 7)
│   ├── access/          # who has which keys, who may open which file (ch 5)
│   ├── updates/         # the new parental leave policy (ch 2)
│   ├── make-legal.ts    # Noor's 3,000 contracts (ch 4), into data/large/
│   └── questions.jsonl  # the answer key
│
├── lib/                 # code the chapters share
├── app/                 # the course app: server.ts (Node HTTP + Vite), web/ (React)
├── tests/               # unit and integration tests: pnpm test
└── modules/
    ├── 01-vector-basics/
    ├── 02-llm-and-its-limits/
    ├── 03-basic-rag/
    ├── 04-job-queues/
    ├── 05-who-can-see-what/
    ├── 06-agents/
    └── 07-subagents/
```

**Every chapter = one folder = a README + numbered files.** The app reads them: README → the lesson and its slides, numbered files → the steps.
Run them in order: `node modules/03-basic-rag/04-search.ts`.
The README is the lesson: each `##` section goes problem → idea → visual → the steps that build it.

When something is useful to a later chapter (like `embed()` or the agent loop), it moves to `lib/`. That's it.

---

## The answer key (`data/questions.jsonl`)

```json
{"q": "How many vacation days do I get?", "answer": "25 days of annual leave",
 "quote": "Full-time staff get 25 days of annual leave a year", "tags": ["synonym"]}
```

A search result counts as correct if it contains the `quote`. This works no matter how we chunk.
Rows with `as` are asked as that person (chapter 5): `expect` says whether they may see the quote. Rows with `chapter` (6, 7) list every sentence a full answer `needs`.

---

## The chapters

| # | Part | Chapter | The problem that starts it |
|---|---|---|---|
| 1 | Foundations | Vectors: how computers compare things | Arjun announces SimAI; to match “days off” with “annual leave”, SimAI compares vectors, the way a shop picks a laptop for you |
| 2 | Foundations | An LLM, and what it gets wrong | v0, an LLM alone, tells Leo 20 vacation days: next-word guessing, private files it never saw, the context window; the fix is to look it up |
| 3 | SimAI v1 | Basic RAG | Live in #ask-hr by Friday: “25 days [1]” |
| 4 | Scale | Job queues: every file, every change | Every team uploads all day: 3,000 contracts at once, the same files twice, edits, copies, deletions |
| 5 | Access | Who can see what | Aman asks “What is my salary?”, and SimAI answers from Leo's payslip |
| 6 | Agents | Agents & agentic search | Sam's question needs 7 pages; one search finds 0. An agent: first on the web, then over Simform's files as the person asking |
| 7 | Agents | Subagents: a team of agents | Arjun's question needs about 33 lookups; one agent runs out of steps. SimAI v5 hands each department to a helper, all at once |

The folder number is the chapter number. The “Chapter” column in `SCOREBOARD.md` uses the same numbers.

---

## The app: RAG and agents in production (looks like core-loop)

**Same design as core-loop**: same color tokens (light + dark), Manrope + JetBrains Mono, sidebar, centered column, popovers.

**Design rules:** neutral grayscale (color only for small status dots) · hairline borders and faint tint fills, no colored accent strips or tinted callouts · core-loop button sizes and table style · show one thing at a time: side panels closed until opened, lessons and steps revealed step by step.

- **Learn**: the lesson, one part at a time; each `##` of the README is a part, its visuals live in `app/web/viz/`.
- **Present** (P): the lessons as slides, for teaching.
- **Playground**: one tab per chapter that built something to try (3 Basic RAG, 4 Job queues, 5 Who can see what, 6 Web agent and Agentic RAG, 7 Subagents). Each uses only its own chapter's data.
- **Setup**: start and stop the services, sign ChatGPT accounts in, paste the TinyFish key.

---

## Setup before chapter 1

- Podman VM: 6 CPU / 8 GB / 30 GB
- Models downloaded with LM Studio: Qwen3-Embedding-4B, Qwen3-0.6B
- `llama-server` runs them, started from the app's Setup page (lib/services.ts)
- ChatGPT: sign in on the app's Setup page, once per account
