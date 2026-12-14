# RAG and agents in production

A hands-on course. You build **SimAI**, the assistant that answers anything about **Simform**, a 400-person software company: from a single vector to a working assistant that answers with sources. Everything runs on your own computer, for free.

It is one continuous engineering story ([STORY.md](STORY.md)) that starts from zero: the vector maths everything runs on, what a language model is and where it fails, and why retrieval fixes that. Then you build a working RAG system over Simform's 60 files, take in every team's files through a job queue: 3,000 contracts at once, edits, copies and deletions, then make sure each person only gets answers from what they may see, and finally turn SimAI into an agent that picks its own searches and hands big questions to a team of helper agents. Seven chapters, start to finish. Every idea arrives only after a real problem in Simform's story needs it, with the options and their trade-offs, a visual, real numbers, and code you run. One answer key ([data/questions.jsonl](data/questions.jsonl)) measures search quality ([SCOREBOARD.md](SCOREBOARD.md)).

## What you need

| What | Why | Install |
|---|---|---|
| [Node.js](https://nodejs.org) 24 or later | runs everything (TypeScript, tests, the app) | `brew install node`, or [nvm](https://github.com/nvm-sh/nvm): `nvm install 24`; then `npm install -g pnpm` |
| [Podman](https://podman.io) | Qdrant (chapter 3), Redis (chapter 4), Postgres (chapter 5) and Docling (scanned PDFs), in containers | `brew install podman podman-compose` |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | runs the local models (`llama-server`) | `brew install llama.cpp` |
| [LM Studio](https://lmstudio.ai) | downloads the models | in LM Studio, download Qwen3-0.6B and Qwen3-Embedding-4B |
| A ChatGPT account (free is fine) | writes the answers | used through [aisubs](https://www.npmjs.com/package/aisubs), right inside the app |

**Why llama.cpp and not LM Studio's own server?** LM Studio downloads the models, and the course runs those same files with `llama-server`. Two reasons. On some Macs LM Studio's engine fails to load models. And chapter 2 needs each word's probability, which LM Studio's API doesn't return.

The course looks for the models where LM Studio saves them (`~/.lmstudio/models`). If yours are elsewhere, set `MODELS_DIR` in `.env`.

## Start

```bash
pnpm install
```

```bash
cp .env.example .env
```

```bash
pnpm app
```

Open http://localhost:4000 and click **Setup** at the bottom left:

1. Press **Start** next to each service. A model takes about 10 seconds to load.
2. Under **ChatGPT accounts**, press **Sign in with ChatGPT** and sign in on the tab that opens. To use more accounts, type a name (like `work`) and press **Add account**; questions then take turns between them.

Each chapter's side panel lists the services its code needs.

## Learn

Follow the chapters in order. Each chapter has a lesson in the app and, from chapter 3, a **Playground** to try it yourself.

Each chapter also has numbered step files next to its lesson (`modules/03-basic-rag/04-search.ts`, …). Each is a plain file: run it in a terminal to see that step for real.

```bash
node modules/03-basic-rag/04-search.ts
```

The services you start on the Setup page keep running when you close the app. Stop them there when you're done.

## The chapters

| Phase | Chapters |
|---|---|
| Foundations | 01 vectors: how computers compare things · 02 an LLM, and what it gets wrong: next-word guessing, never seeing Simform's files, the context window, and the fix (look it up) |
| SimAI v1 | 03 basic RAG: read, cut, embed, store, search by meaning (and why cosine), answer with sources |
| Scale | 04 job queues, every file, every change: a job queue in Redis (BullMQ), workers, retries and a failed list; files uploaded twice, edited, copied and deleted |
| Access | 05 who can see what: keys and `allowed` lists, the filter inside the search (Qdrant), a guard inside the database (Postgres + pgvector, Row-Level Security) |
| Agents | 06 more than one search: what an agent is (an LLM in a loop with tools), a web agent (AI SDK + TinyFish), agentic RAG over Simform's files, as the person asking · 07 subagents: a main agent hands each part of a big question to a helper agent, all at once, and gets back only their answers |

The whole story is in [STORY.md](STORY.md).

## What's where

```
modules/      one folder per chapter: README.md (the lesson) + numbered steps
lib/          code the chapters share; it grows as the course goes on
app/          the course app (Node's HTTP server + Vite + React)
data/docs/    Simform's documents, the shared drive (chapter 5), Engineering and PeopleHub (chapter 6), every department's leads (chapter 7)
data/access/  who has which keys, and who may open which file (chapter 5; Sam joins in chapter 6, Arjun in 7)
data/questions.jsonl   the test questions with their expected answers (chapter 3)
tests/        unit and integration tests: pnpm test
SCOREBOARD.md quality after every change
```

## Teaching with it

**Present** (or the P key) turns a lesson into slides. Everything runs offline once the models are downloaded, except the ChatGPT answers.
