# Meaning as numbers

> Leo writes “days off”. The handbook says “annual leave”. Search has to match meaning, not letters.

Chapter 1 gave every token a vector. Now a whole text gets one. Press **Next** on each picture.

## A whole text → one vector

```viz
text-vector
```

- An **embedding model** turns any text into one vector. Ours, Qwen3-Embedding-4B, gives 2,560 numbers.
- Same meaning → same direction, even with no words in common.

## How close?

```viz
measures
```

- **Cosine** = angle only. **Dot product** = angle × length. **Euclidean** = distance between the tips.
- Our model's vectors all have length 1, so all three agree. We use **cosine**.

## Search: compare with everything

```viz
search-all
```

- Embed every text **once**, ahead of time. Embed the question when it's asked.
- Score them all, keep the **top few**, and send those to the LLM.

## Next problem

Twenty sentences in a file isn't a company. Simform's knowledge is in PDFs, Word files and spreadsheets, and people want an answer with a source, not a score.
