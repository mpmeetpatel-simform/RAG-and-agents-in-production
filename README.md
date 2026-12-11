# RAG: basics to production

A hands-on course. You build an HR assistant for **Simform**, a small company, from a single vector to a working assistant that answers with sources. Everything runs on your own computer, for free.

It is one continuous engineering story ([STORY.md](STORY.md)) that starts from zero: what a vector is, what a language model is and where it fails, why retrieval fixes that, and the maths of meaning. Then you build a working RAG system over Simform's 60 files. Later chapters (scale, security, better search, production, agents) will be added later, written a new way. Every idea arrives only after a real problem in Simform's story needs it, with the options and their trade-offs, a visual, real numbers, and code you run. One answer key ([data/questions.jsonl](data/questions.jsonl)) measures search quality ([SCOREBOARD.md](SCOREBOARD.md)).

## What you need

| What | Why | Install |
|---|---|---|
| [Node.js](https://nodejs.org) 24 or later | runs everything (TypeScript, tests, the app) | `brew install node`, or [nvm](https://github.com/nvm-sh/nvm): `nvm install 24`; then `npm install -g pnpm` |
| [Podman](https://podman.io) | Qdrant (chapter 5), Docling, and later Postgres and Redis, in containers | `brew install podman podman-compose` |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | runs the local models (`llama-server`) | `brew install llama.cpp` |
| [LM Studio](https://lmstudio.ai) | downloads the models | in LM Studio, download Qwen3-0.6B, Qwen3-Embedding-4B, Qwen3-Embedding-0.6B and Qwen3-Reranker-0.6B |
| A ChatGPT account (free is fine) | writes the answers | used through [aisubs](https://www.npmjs.com/package/aisubs), right inside the app |

**Why llama.cpp and not LM Studio's own server?** LM Studio downloads the models, and the course runs those same files with `llama-server`. Two reasons. On some Macs LM Studio's engine fails to load models. And chapter 2 and the reranker need each word's probability, which LM Studio's API doesn't return.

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

Setup shows only what the chapter you're on needs. More services appear as you go.

## Learn

Follow the chapters in order. Each chapter has a lesson (**Learn**), the files to run (**Steps**) and, from chapter 5, a **Playground**. The app shows only what you've reached: new parts unlock as you go.

Every step is a plain file, so you can also run it in a terminal, and get the same output as in the app:

```bash
node modules/04-vectors-and-similarity/01-first-embedding.ts
```

The services you start on the Setup page keep running when you close the app. Stop them there when you're done.

## The chapters

| Phase | Chapters |
|---|---|
| Foundations | 01 vectors: the basics · 02 LLM foundations · 03 why RAG · 04 search by meaning |
| Build RAG | 05 basic RAG: read, cut, embed, store, search, answer with sources |

More chapters will follow.

## What's where

```
modules/      one folder per chapter: README.md (the lesson) + numbered steps
lib/          code the chapters share; it grows as the course goes on
app/          the course app (Node's HTTP server + Vite + React)
data/docs/    Simform's documents (and two other companies, for later chapters)
data/questions.jsonl   the test questions with their expected answers (chapter 5)
tests/        unit and integration tests: pnpm test
SCOREBOARD.md quality after every change
```

## Teaching with it

Turn on **Teacher view** in the app to see every chapter at once. **Present** (or the P key) turns a lesson into slides. Everything runs offline once the models are downloaded, except the ChatGPT answers.
