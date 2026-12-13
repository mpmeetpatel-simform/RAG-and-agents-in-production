# How an LLM works

> SimAI needs a voice: an LLM. It writes one guessed word at a time.

Arjun: “SimAI should answer like a colleague.” That takes an **LLM** (large language model), like ChatGPT, Qwen or Claude.

**How does an LLM write a reply to Leo?** Four pictures, one idea each.

## It guesses the next word

**How does SimAI write a reply?** You be SimAI.

> **Everyday example:** your phone's keyboard suggesting the next word.

```viz
next-word
```

- Read the text so far → give each word a **chance** → pick one → repeat.
- It picks what **sounds likely**, not what's **true**: “20 days” sounds as fine as “25”. Chapter 3 comes back to this.

## It reads tokens, as numbers

**What does the LLM actually read?**

> **Everyday example:** sounding out a long word: “re-im-burse-ment”.

```viz
tokens
```

- **Tokens**: common words whole, rare words in pieces. About **4 characters** each.
- Token → **ID** → **vector** (chapter 1).

## Each word looks at the others

**“leave”: time off, or going home? How does it know?**

> **Everyday example:** “I'm going to leave”, said holding a suitcase.

```viz
look-around
```

- Each word **looks at the others** and its vector turns toward their meaning.
- This is **attention**. It fixes chapter 1's “one word, one vector” problem.

## Where its guesses come from: training

**Where do the chances come from?**

> **Everyday example:** a fill-in-the-blank quiz. Guess, check, learn.

```viz
training
```

- Guess the next word, check, **adjust**. Repeat over trillions of words.
- The adjusted numbers are the **weights**. The text itself isn't kept.

## The whole loop

**Every time Leo sends a message, this runs once for every token of the reply:**

```flow
Leo's message | Tokens | Vectors | *Words look at each other | Chances for the next word | Pick one | ↻ Add it, again
```

## SimAI so far, and the next problem

```viz
simai 2
```

**SimAI v0** (an LLM, nothing else) goes into a one-day pilot. Leo and Aman, a new developer, try it. By 5 pm, Priya has four bugs.
