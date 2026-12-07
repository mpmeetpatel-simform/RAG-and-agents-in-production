# Better retrieval

> Search by words too, then put the best answer first.

Support asks “How do I fix error E-4471?” Search returns E-4764, E-4871, E-4457… To meaning search, every error code means “something is broken”.

## Search by words too

**Problem:** codes and names need the exact word.

> For “books about VPN problems”, ask a librarian. For one exact code, use the index at the back of the book.

**BM25** is word search where **rare words count more**: “4471” is in 3 chunks, “how” in a thousand.

```viz
word-weights
```

**Build it:** steps 01–03

## Use both

**Problem:** words find codes; meaning finds “annual leave” for “vacation”. Each misses what the other finds.

> Two judges score on different scales. Pick who both put near the top.

Run both searches. Rank each chunk by its **place** in the two lists. High in both wins.

```viz
rrf
```

**Real:** every answer is now in the top 5 (recall@5 **0.95 → 1.00**).

**Build it:** step 04

## Found, but not first

**Problem:** the right chunk is in the top 5, but often 3rd or 4th. The model reads the top best.

- **hit@1:** how often the right chunk is **first**. 0.77 = 77 of 100.
- **MRR:** 1 ÷ its place (1st = 1, 2nd = 0.5), averaged. How high it usually sits.

```viz
metrics
```

## Rerank

**Problem:** put the right chunk first.

> Hiring: skim 500 CVs, interview 20, hire 5.

A **reranker** is a small model on your Mac that reads the question and a chunk **together**: does this answer it?

```viz
rerank
```

**Real:** hit@1 **0.77 → 0.92**. Cost: about 0.8 s more.

**Build it:** steps 13–14

## Four small fixes

**Problem:** a few questions still go wrong, each for its own reason.

```viz
torn-page
```

- **Follow-ups:** “and for part-timers?” → rewrite it into a full question first.
- **Lost title:** “The weekly meeting is…”: which team? → put the page title on every chunk.
- **Copies:** the top 5 say one thing five times → skip near-copies.
- **Too much:** 10 chunks bury the answer → send only the best few (425 → 72 tokens).

**Build it:** steps 05–12, 15

## The whole search

```viz
arch retrieval
```

**Measure it:** recall@5 **1.00**, hit@1 **0.92**, in 0.9 s. Play **The scores** to see each step's share.

**Build it:** step 16

## Next problem

It goes live for 400 people. Blank screens, an account that runs out, a poisoned PDF, and nobody can tell why an answer was wrong.
