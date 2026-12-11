# The story

The course is one story, told in order. Every chapter, visual, step file and slide follows it. Read this before writing or changing a chapter.

## Who's in it

- **You**: a developer at **Simform**, a 400-person company. You can write code. You know nothing about LLMs, RAG or agents. By the last chapter you'll have built, measured and shipped all three.
- **Priya Shah** runs HR (her team page is `data/docs/simform/teams/hr.md`). Her team answers the same questions fifty times a week. She's the one who asks you to build this. HR owns the policies, and changes one in March 2026, which matters in a later chapter.
- **Leo Costa** runs the Support team. He asks HR questions the way people do: “how many days off do I get?”, “we're having a baby in May, how long can I take?”. His questions are the test cases of the whole course.
- **Simform's files**: about 60 documents in `data/docs/simform/`, in every format a company has (PDF, Word, Excel, HTML, Markdown, scans). Two other companies, Globex and Initech, are kept for later chapters.

## The facts the story leans on

They come from Simform's own files (`data/corpus.ts`), so every chapter can point at the page that says so.

| Fact | Where |
|---|---|
| Full-time staff get **25 days** of annual leave a year | Employee Handbook 2026 › Annual leave |
| The words people use (“vacation days”, “days off”) are **not** the words the handbook uses (“annual leave”) | the reason keyword search fails, chapters 1 and 4 |
| Parental leave was **12 weeks**; from **1 March 2026** it is **20 weeks** | Parental Leave Policy, and its update in `data/updates/` (for a later chapter) |
| You can buy up to **5 extra days** of leave | HR FAQ |

## The arc

Each chapter opens with a problem from the story, and only then brings the idea that fixes it. Each chapter ends with the next problem.

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 1 | Vectors: the basics | Leo can't find anything on the intranet: search matches letters, the old chatbot matches scripts. A computer only does arithmetic, so meaning has to become numbers. | IDs and one-hot, what a vector is (list, arrow, length, direction, bytes), words as vectors, cosine |
| 2 | How an LLM works | One vector per word can't tell “leave” (time off) from “leave” (go home). LLMs give every token a vector that fits its sentence, and answer plain English. You open one up. | Tokens, the token's vector, attention, a score for every token, sampling, the loop; training vs using; why it isn't a search, and why it sounds sure when it's wrong |
| 3 | Where it falls short, and the fix | You put an LLM behind Simform's chat. Leo's tests fail: it forgets his name, it can't take the whole handbook, and it invents Simform's parental leave. You weigh pasting everything, fine-tuning and looking it up. | Stateless, the context window, frozen and private knowledge, hallucination; prompt stuffing vs fine-tuning vs RAG |
| 4 | Search by meaning | “Find the right page” fails at once: “vacation days” never matches “annual leave”. | Embeddings for whole texts, similarity, search by meaning |
| 5 | Basic RAG | HR says yes. From the handbook PDF to “25 days [1]”. | Read, cut, embed, store in a vector database (Qdrant), find the nearest, answer with sources |

Chapters 1–5 are written to this story. The chapters after 5 will be written later, a new way.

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
