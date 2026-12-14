# An LLM, and what it gets wrong

> SimAI needs a voice: an LLM. On its own, it told Leo 20 vacation days. The handbook says 25.

Arjun: “SimAI should answer like a colleague.” That takes an **LLM** (large language model), like ChatGPT, Qwen or Claude.

**SimAI v0** is just that: an LLM behind a chat. Leo tries it for a day. Why does it go wrong, and what fixes it?

## It guesses the next word

> **Everyday example:** your phone's keyboard suggesting the next word.

```viz
next-word
```

- Read the text so far → give each word a **chance** → pick one → repeat.
- It picks what **sounds likely**, not what's **true**.

## It never read Simform's files

**Where do the chances come from?**

```viz
cutoff
```

- Only **numbers** are kept from training, no pages. So it can't look anything up, or say where an answer came from.

## It reads only so much at once

**Priya: “Just give it the whole HR drive.”**

```viz
window
```

- It reads **tokens**: pieces of words, about **4 characters** each. The **context window** is the most it reads in one go.
- So we can't send everything. We must send **only the right page**.

## The fix: look it up, then answer

> **Everyday example:** an open-book exam.

```viz
open-book
```

- **R**etrieve the page → **A**ugment the prompt with it → **G**enerate the answer, citing **[1]**.
- Why not train it more on Simform's files (**fine-tuning**)? The files change every week, and it would still guess.
- Why not paste every file in? They don't fit.

## SimAI so far, and the next problem

```viz
simai 2
```

Priya hands over HR's **60 files**: “Live in #ask-hr by Friday.” RAG's first step is **find the right page**, and Leo types “vacation days” while the handbook says “annual leave”. Matching letters won't find it.
