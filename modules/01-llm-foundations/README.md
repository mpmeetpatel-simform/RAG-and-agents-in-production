# How an LLM works

> Computers couldn't understand a question in plain English. Then LLMs could. Here's what they actually do.

You work at **Simform**. **Priya** runs HR and wants the intranet to answer staff questions. Press **Next** on each picture.

## Before LLMs

```viz
before-llm
```

- Search matched words letter for letter. It didn't understand meaning.

## An LLM guesses the next word

```viz
llm-loop
```

- **LLM** = large language model. It writes by guessing the next word, over and over.

## The full lifecycle

```viz
inside
```

- **Encode:** text → tokens → ID numbers. **Decode:** ID → the same vocabulary → text.
- In between, it's numbers only: **vectors** (similar meaning, similar numbers), **layers**, and **scores**.
- GPT and Qwen are **decoder-only** models: this one loop, repeated, is the whole thing.

## A vector: direction and length

```viz
vector-space
```

- A vector is an arrow: its **direction** carries the meaning; its **length** is its magnitude.
- **Cosine similarity** compares directions: 1 = same way, 0 = unrelated, −1 = opposite. Chapter 3 uses it to search.

## Is it searching? No.

```viz
not-a-search
```

- It answers from what it learned, like someone talking from memory. It can't show you a source.

## It learns from text, and it guesses

```viz
tiny-model
```

- When it doesn't know, it still answers. A confident wrong answer is called a **hallucination**.

## Next problem

You put an LLM behind Simform's HR chat. Leo from Support tries it, and it goes wrong.
