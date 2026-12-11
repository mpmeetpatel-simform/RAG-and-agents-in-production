# Basic RAG

> Leo asks “How many vacation days do I get?”. Build the thing that answers “25 days [1]” from Simform's 60 files.

## The whole flow

```viz
rag-flow
```

Two halves: **once per file** (read, cut, embed) and **every question** (embed, find nearest, prompt, answer).

## ① Read

```viz
read-files
```

## ② Cut

```viz
cut-page
```

## ③ Find

```viz
find-nearest
```

The dots live in **Qdrant**, a vector database: each chunk's numbers next to its text. One request finds the 5 nearest.

## ④ Answer

```viz
prompt-blocks
```

## Next problem

Then Legal uploads 3,000 files at once. The page freezes, and 40 minutes later it times out. Which files made it in? Nobody knows.
