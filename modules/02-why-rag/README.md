# Giving it Acme's knowledge

> The model has never read Acme's files. There are four ways to give it what's in them. Which one meets everything Acme needs?

Your manager wants a plan by Friday. List what Acme needs, then test every option against it.

## Four options

**Problem:** “just give it our files” can mean very different things.

Acme needs answers that come from Acme's facts, update the same day, show a source, respect who may see what, work for thousands of files, and stay cheap.

- **Ask as is:** hope it knows.
- **Fine-tune:** train it more on Acme's files.
- **Paste everything:** all files in every prompt.
- **Look it up:** find the few pages that answer, paste only those.

```viz
options
```

> Fine-tuning is making a new hire memorise the handbook: they mix up numbers, and must re-learn every rule change. Looking it up is handing them the right page.

Fine-tuning is good for tone and format, not for facts that change.

## An open-book exam

**Problem:** the model can't know Acme's rules, but it reads very well.

> An open-book exam: don't memorise. Find the page, answer from it, point at it.

So for each question: find the right page, put it in the prompt, and ask the model to answer only from it and say which page.

```viz
hand-the-page
```

**Real:** “How many vacation days do Acme employees get?” Alone, ChatGPT guesses. With one paragraph pasted in: “25 days a year, plus public holidays [1]”, from about 100 tokens.

**Build it:** step 01

## This is RAG

**Problem:** give the idea a name, and know what it costs.

**RAG** (retrieval-augmented generation) = **find** the pages → **add** them to the prompt → **answer** from them, with sources.

What it costs:

- If search misses the page, the model can't use it. Most of this course is about finding the right page.
- A short wait for the search.
- Badly read files give bad pages.

What you get: same-day updates, sources, permissions, and small prompts.

## Next problem

Someone types “vacation days”. The policy says “annual leave”. Ctrl+F finds nothing. How can a computer find text that means the same thing in other words?
