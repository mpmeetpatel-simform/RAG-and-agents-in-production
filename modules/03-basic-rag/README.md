# Basic RAG

> By Friday, SimAI v1 answers “25 days [1]” from Simform's 60 files.

Priya hands over HR's 60 files. Goal: **SimAI v1**, live in **#ask-hr**.

**How do 60 files become “25 days [1]”?** Four steps: read, cut, find, answer.

## The whole flow

**What happens once, and what happens on every question?**

> **Everyday example:** a library. Index every book once; then answer each question from the index.

```viz
rag-flow
```

- **Once per file:** read → cut → embed → store.
- **Per question:** embed → find nearest → prompt → answer.

## ① Read

**The files are PDF, Word, Excel, web pages. How does SimAI read them?**

```viz
read-files
```

- One reader per format → **plain text**. Keep the **headings**, drop the junk.
- Scans need **OCR** (reading letters from a picture).

## ② Cut

**The handbook covers 10 topics. Leo needs one paragraph. What do we embed?**

> **Everyday example:** you look up one recipe, not the whole cookbook.

```viz
cut-page
```

- One vector for many topics is a blur. Cut into **chunks**, one topic each.
- Cut at the **headings**.

## ③ Find

**Leo types “vacation days”. The handbook says “annual leave”. Which chunks answer him?**

```viz
find-nearest
```

- An **embedding model** turns each chunk, and the question, into **one vector** (2,560 numbers). Same meaning → same direction, even with different words.
- Each chunk is a dot; Leo's question is the **★**. Keep the **5 nearest**.
- The vectors live in **Qdrant**, a **vector database**: built to find nearest vectors fast.

## Why cosine?

**Chapter 1 had three ways to compare vectors. Which one finds the right chunk?**

```viz
why-cosine
```

- Chunks come in **every length**, and length isn't meaning.
- On raw numbers, **distance** favours **short** chunks and **dot product** favours **long** ones. **Cosine** ignores length: only **what it's about** counts.
- Our embedding model already scales every vector to **length 1**, so there all three agree. Cosine stays right even with a model that doesn't: SimAI's Qdrant collection is set to `distance: 'Cosine'`.

## ④ Answer

**How do we stop the LLM making things up?**

```viz
prompt-blocks
```

- Prompt = **rules + numbered sources + question**.
- Rules: only use the sources, cite **[1]**, else say **“I don't know”**.
- Turn a rule off and see what breaks.

## Launch day

**Does it work?**

- Leo: “How many vacation days do I get?” → **25 days [1]**. ✓
- Priya clicks **[1]** and sees the handbook section. Now she trusts it.
- Not in the files → **“I don't know”**. No more “20 days”.
- Ask it yourself: **Playground → 4 · Basic RAG**.

## SimAI so far, and the next problem

```viz
simai 3
```

Arjun: “Now the **whole company**.” Legal uploads 3,000 files at once. The page freezes, then times out. Which files made it in? Nobody knows.
