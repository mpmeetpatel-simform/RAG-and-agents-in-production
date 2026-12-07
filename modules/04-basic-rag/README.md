# Basic RAG

> The whole idea in one picture, then each part built for real.

HR says yes: build it for Acme's 60 files, from a Word file on the shared drive to “25 days a year [1]” on screen.

## The simplest RAG

**Problem:** before any detail, see that the idea works.

Two halves:

- **Once per file:** read it, cut it into pieces (**chunks**), turn each into numbers, keep them.
- **Every question:** turn it into numbers, find the closest chunks, paste them into the prompt, let the model answer.

Press **Run the whole thing**, then click any stage:

```viz
pipeline
```

**Build it:** step 01 (about 30 lines)

## The architecture

**Problem:** “top 3 sentences from a list” hides the hard parts: PDFs, storage, the prompt, and knowing it works.

Click a box, or pick a scenario and press **Play**:

```viz
arch basic
```

## What runs it

**Problem:** boxes on a diagram are ideas. What actually runs each one?

```viz
stack 4
```

New: **Postgres** keeps the files and their numbers; **Docling** reads scanned PDFs.

## Reading files

**Problem:** search only finds what the reader gives it. Junk in, junk out.

> Copying a recipe from a magazine: skip the ads, keep each step under its heading.

A scanned PDF is a picture with no text. A web page is mostly menus. A spreadsheet row means nothing without its column names.

```viz
file-to-text
```

Every reader returns text plus its **heading** and **page**, so an answer can later say “Handbook › Annual leave, page 1”.

**Build it:** steps 02–05

## Cutting into chunks

**Problem:** one vector for the whole handbook is an average of everything. Ask about leave, and leave is drowned out.

> Cutting a pizza along the toppings, so each slice has one thing.

```viz
chunker
```

- **Fixed size:** simple, but cuts mid-sentence.
- **By sentence:** whole sentences, but ignores topics.
- **By heading:** follows the author's sections. **We use this**: the heading becomes the source.

**Build it:** steps 06–07

## Storing: embed once

**Problem:** every script so far re-reads every file and throws the numbers away when it ends.

Embed each file once and keep the result in **Postgres**, a normal database, with **pgvector** added so it can store and compare vectors. Two tables: `documents` (one row per file, with a fingerprint so unchanged files are skipped) and `chunks` (text, heading, page, vector). Run step 09 and watch the rows arrive.

```viz
db 04-documents-chunks
```

**Build it:** steps 08–09

## Searching: one query

**Problem:** find the 5 closest chunks among thousands.

```sql
select heading, content
from chunks
order by embedding <=> $1   -- <=> = cosine distance
limit 5;
```

```viz
watch-query
```

**Real:** “How many vacation days do I get?” → Handbook › Annual leave first. No chunk contains “vacation”.

**Build it:** step 10

## Answering with sources

**Problem:** Priya wants “25 days a year”, and a way to check it, not five chunks.

The model sees one thing: the prompt. Rules, numbered sources, the question.

```viz
anatomy
```

Each rule stops a real failure:

- **Use only the sources.** Or it answers from another company's policy.
- **Put [n] after each fact.** Or nobody can check it.
- **Say “I don't know”.** Or it makes something up.

**Build it:** steps 11–13

## How good is it?

**Problem:** your manager asks “how good is it?” You've tried three questions.

Write down real questions, each with **the sentence that answers it**: “How many vacation days do I get?” → “Full-time staff get 25 days of annual leave a year”. Acme's **answer key** has 61. Run them all after every change, and score them with one number, **recall@5**:

- **Means:** how many questions had the right sentence in the top 5.
- **Measures:** can the model answer at all? It only reads those 5.
- **Reads as:** 0 to 1, higher is better. 0.95 = 19 of 20.

```viz
metrics recall
```

**Acme's first score:** **0.95**. The 3 misses are all error codes like E-4471.

**Build it:** steps 14–15

## Next problem

Then Legal uploads 3,000 files at once. The page freezes, and 40 minutes later it times out. Which files made it in? Nobody knows.
