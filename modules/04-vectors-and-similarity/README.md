# Search by meaning

> Leo writes “days off”. The handbook says “annual leave”. Search has to match meaning, not letters.

Chapter 1 gave a word a vector. Chapter 2 showed an LLM giving every token a vector that fits its sentence. Now a **whole text** (a question, a paragraph) gets one vector, so a question can find the page that answers it. Press **Next** on each picture.

## A whole text → one vector

An **embedding model** is a program that reads any text and gives back one vector. Turning text into a vector is called **embedding** it.

> **Everyday example:** a library card that sums up a whole book in a few lines. You can compare two cards without reading both books.

```viz
text-vector
```

- One text in, **one vector** out, however long or short the text.
- Our embedding model is called Qwen3-Embedding-4B. Each vector it gives has **2,560 numbers**.
- Texts that **mean** the same thing get vectors that **point the same way**, even with no words in common.

## How close?

Chapter 1 used the angle to compare two vectors. There are two other common ways. Here are all three.

> **Everyday example:** two people's houses. Are they in the same direction from the city centre? How far apart are they? Different questions, different answers.

```viz
measures
```

- **Cosine**: only the direction counts. 1 = same direction.
- **Dot product**: direction and length together. Longer arrows score higher.
- **Euclidean distance**: how far apart the tips of the arrows are. Smaller = closer.
- Our model makes every vector the same length (1), so all three give the same ranking. We use **cosine**.

## Search: compare with everything

Now put it together: find the sentences in Simform's handbook that are closest to Leo's question.

```viz
search-all
```

- **Ahead of time:** embed every sentence **once** and keep the vectors.
- **When Leo asks:** embed his question the same way.
- **Compare** it with every sentence, **sort** by score, and keep the **top few**. Those go to the LLM.

## Next problem

Twenty sentences isn't a company. Simform's knowledge is in 60 files: PDFs, Word files and spreadsheets. And Leo wants an answer he can trust, with a source, not a list of scores.
