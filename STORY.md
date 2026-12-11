# The story

The course is one story, told in order. Every chapter, visual, step file and slide follows it. Read this before writing or changing a chapter.

## Who's in it

- **You**: a developer at **Simform**, a 400-person company. You can write code. You know nothing about LLMs, RAG or agents. By the last chapter you'll have built, measured and shipped all three.
- **Priya Shah** runs HR (her team page is `data/docs/simform/teams/hr.md`). Her team answers the same questions fifty times a week. She's the one who asks you to build this. HR owns the policies, and changes one in March 2026, which breaks things in chapter 5.
- **Leo Costa** runs the Support team. He asks HR questions the way people do: “how many days off do I get?”, “we're having a baby in May, how long can I take?”. His questions are the test cases of the whole course.
- **Simform's files**: about 60 documents in `data/docs/simform/`, in every format a company has (PDF, Word, Excel, HTML, Markdown, scans). Two other companies, Globex and Initech, arrive in chapter 6.

## The facts the story leans on

They come from Simform's own files (`data/corpus.ts`), so every chapter can point at the page that says so.

| Fact | Where |
|---|---|
| Full-time staff get **25 days** of annual leave a year | Employee Handbook 2026 › Annual leave |
| The words people use (“vacation days”, “days off”) are **not** the words the handbook uses (“annual leave”) | the reason keyword search fails, chapters 1 and 3 |
| Parental leave was **12 weeks**; from **1 March 2026** it is **20 weeks** | Parental Leave Policy, and its update in `data/updates/` (chapter 5) |
| You can buy up to **5 extra days** of leave | HR FAQ |

## The arc

Each chapter opens with a problem from the story, and only then brings the idea that fixes it. Each chapter ends with the next problem.

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 1 | How an LLM works | Leo can't find anything on the intranet: search matches letters, the old chatbot matches scripts. Then LLMs arrive and answer plain English. You open one up. | Tokens, the token's vector, attention, a score for every token, sampling, the loop; training vs using; why it isn't a search, and why it sounds sure when it's wrong |
| 2 | Where it falls short, and the fix | You put an LLM behind Simform's chat. Leo's tests fail: it forgets his name, it can't take the whole handbook, and it invents Simform's parental leave. You weigh pasting everything, fine-tuning and looking it up. | Stateless, the context window, frozen and private knowledge, hallucination; prompt stuffing vs fine-tuning vs RAG |
| 3 | Meaning as numbers | “Find the right page” fails at once: “vacation days” never matches “annual leave”. | Embeddings for whole texts, similarity, search by meaning |
| 4 | Basic RAG | HR says yes. From the handbook PDF to “25 days [1]”. | Read, cut, embed, store in a vector database (Qdrant), find the nearest, answer with sources |
| 5 | Ingestion at scale | 3,000 files freeze the upload; HR's March policy change gives two answers. | Queues, workers, retries, versions |
| 6 | Security and filtering | A Globex user gets Simform's HR-only salary sheet. | Tenants, permissions, row-level security |
| 7 | PostgreSQL + pgvector | “Shouldn't vectors live in a vector database?” | One database for everything |
| 8 | Scaling retrieval | Search reads every row; millions are coming. | Indexes (HNSW, IVFFlat), speed vs accuracy |
| 9 | Better retrieval | E-4471 returns E-4764: close in meaning, wrong code. | Hybrid search, reranking, better chunks |
| 10 | Production | Blank screens, a hit limit, a poisoned PDF, no way to debug. | Streaming, tracing, caching, safety, evals |
| 11 | Agentic RAG | The CEO's question needs a spreadsheet, a sum, then a team page. | Tools, an agent loop, cost |

Chapters 1 and 2 are written to this story. Chapters 3–11 will be rebuilt to it one by one.

## Rules for every chapter

1. **Problem first.** No idea before the story needs it. Show the options and their trade-offs before the choice.
2. **Nothing made up.** Every number on screen is one of three kinds, and says which:
   - **computed**: worked out live by code you can read (a step file, or the visual itself in your browser);
   - **fact**: a documented number with its source (a model's published config, a paper);
   - **illustration**: picked by hand to show an idea, and labelled so.
   A lesson never prints a “real” result that nobody ran. Output from a real model goes in the step's output, not in the lesson text.
3. **One example all the way.** Use Leo's questions and Simform's files. Don't switch to a new example when the old one still works.
4. **For someone who knows nothing.** Plain words. Every term is explained the first time, with an everyday comparison. Code only after the idea.
5. **Every section:** problem → idea (with an everyday comparison) → how it works → a visual to play with → the step that builds it.
6. **Runs without services where it can.** A step that only needs maths runs on Node alone. Steps that need a model say so on their second line, and are never the only way to see the idea.
