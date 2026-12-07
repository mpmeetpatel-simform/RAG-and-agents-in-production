# How an LLM works

> Can ChatGPT just answer Acme's questions? First, see what it really is.

You're the engineer at **Acme**. HR answers “how many vacation days do I get?” fifty times a week. Your manager says: “Just use ChatGPT.” Does that work?

## It guesses the next word

**Problem:** people talk to ChatGPT like a colleague who knows things.

> Your phone keyboard suggests the next word. ChatGPT does the same, trained on far more text.

An **LLM** (large language model) does one thing: look at the text so far, guess the next piece, add it, repeat.

```viz
next-word
```

**Real:** “The capital of France is” → “ Paris” (65% sure). It writes what is likely. Likely isn't always true.

**Build it:** step 01

## Tokens

**Problem:** limits and prices are counted in tokens, not words.

A **token** is a piece of a word. Common words are one token; rare words and codes split into several.

```viz
tokens
```

**Real:** “self-certify” is 3 tokens. Acme's travel policy: 465 letters, 104 tokens. Rough rule: **4 letters ≈ 1 token**.

**Build it:** step 02

## Learned once, then frozen

**Problem:** “It knows so much. Why not our leave policy?”

> A doctor who studied for years, then stopped reading. Great on the textbooks; has never seen your file.

- **Training:** once, for months, on public text. Then it's frozen.
- **Using it:** every question. Nothing you type changes it.

Acme's files were never in that text.

```viz
training
```

## No memory

**Problem:** a chat feels like it remembers you.

> A waiter with no memory: you hand over your whole order on a note, every time they come back.

Each turn, the app sends the **whole chat** again. The rule for the rest of the course: **whatever the model should use must be in the prompt.**

```viz
chat-stack
```

## The context window

**Problem:** then paste all of Acme's files into the prompt?

The **context window** is how much text the model can read at once. Everything in it is paid for, on every question.

```viz
context-window
```

**Real:** Acme's 60 policies are ~4,500 tokens: they fit. Add Legal's archive: 205,749, too big for a 128,000-token window. And 400 people asking 3 questions a day would send **247 million** tokens a day, against **1.8 million** if each question got only the 5 pieces it needs.

**Build it:** step 03

## It makes things up

**Problem:** ask about Acme, and it answers anyway, sure of itself.

There's always a “likely next word”, so it never stops to say “I don't know”. When it doesn't know, it writes something that sounds right: a **hallucination**.

```viz
knows
```

**Real:** “At Acme, the primary caregiver gets this many weeks of parental leave:” → the small model says **12**. The real policy says **20**.

**Build it:** step 04

## What's running

**Problem:** “the model”, “the server”, “the app”: what are they, and where do they run?

```viz
stack 1
```

Two models so far: a small one on your Mac, to look inside, and ChatGPT, to answer. **Node.js** runs our TypeScript and connects them.

## Next problem

It writes well, but knows nothing about Acme, forgets everything between turns, and can't fit the whole company in one prompt. How do we give it Acme's knowledge?
