# Where it falls short, and the fix

> An LLM behind Simform's HR chat fails in three ways. One idea fixes all three.

Leo from Support tests the new HR chat. Press **Next** on each picture.

## It forgets

```viz
stateless
```

- The model is **stateless**: it keeps nothing. Whatever it should use must be in the request.

## It can only read so much

```viz
window
```

- The **context window** is how many tokens fit in one request. Past it, things get cut.

## It never read Simform's files

```viz
cutoff
```

- It learned from public text up to a date. Your private documents were never part of it.

## Three ways to fix it

```viz
needs
```

- Looking up the right page wins: right facts, always current, small prompts.

## RAG: look it up, then answer

```viz
open-book
```

- **RAG** = retrieval-augmented generation: **retrieve** the page, **augment** the prompt, **generate** the answer.
- It's only as good as the page it finds.

## Next problem

Leo writes “days off”, but the handbook says “annual leave”. How do you find a page that **means** the same thing in other words?
