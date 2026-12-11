# How an LLM works

> Chapter 1 gave each word one vector, so “leave” had only one meaning. An LLM gives every word a vector that fits its sentence, then uses those vectors to write an answer.

ChatGPT, Qwen and Claude are all **LLMs**. Leo's questions need an answer in plain English, and an LLM can write one. This chapter opens one up, one small step at a time. Press **Next** on each picture.

## An LLM guesses the next word

An **LLM** (large language model) is a program that writes text. It reads text in small pieces called **tokens**. A token is a word, or a piece of a longer word.

> **Everyday example:** your phone's keyboard suggests the next word as you type. An LLM does the same thing, but far better, and it keeps going until the whole answer is written.

```viz
llm-loop
```

- An LLM does one thing: look at the text so far, and **guess the next token**.
- Then it adds that token to the text and guesses again, **one token at a time**.

## Inside, step by step

Inside, there's no text at all: only numbers. The model keeps a fixed list of every token it knows, called its **vocabulary**, and each token has a number in that list, called its **ID**.

```viz
inside
```

- **Text → tokens → IDs.** The question is cut into tokens, and each token becomes its ID number.
- **IDs → vectors.** Each ID looks up its row in a big table: the token's **vector**, just like the word vectors in chapter 1.
- **Layers** change those vectors, using the other words in the sentence (the next section shows how).
- **Scores → pick → text.** The model scores every token in its vocabulary, picks one, and turns its ID back into text. Then it starts again.

## How “leave” gets the right meaning

Remember chapter 1's problem: “leave” has one vector, but two meanings. Inside the layers, each token **looks at the other tokens** in its sentence and takes on some of their meaning.

> **Everyday example:** if a friend says “I'm going to leave” while holding a suitcase, you know what they mean. You understood the word by looking at what's around it.

```viz
leave-context
```

- Each token decides how much to **pay attention** to every other token, then **mixes in** their vectors.
- In “How much **leave** do I have?”, “leave” looks at “much” and “have”, and moves toward **time off**.
- In “Can I **leave** early on Friday?”, it looks at “early” and “Friday”, and moves toward **going home**.
- This is called **attention**. It is the idea that made today's LLMs possible.

## Is it searching? No.

The model learned by reading a huge amount of public text. All that reading is stored as numbers inside the model, called its **weights**. The text itself is not kept.

```viz
not-a-search
```

- When it answers, it isn't looking anything up. It's guessing from what it learned, like someone talking from memory.
- So it can't show you where an answer came from.

## It learns from text, and it guesses

Let's train a tiny model ourselves and see what it does when it doesn't know something.

```viz
tiny-model
```

- A model only knows what was in the text it learned from.
- When it doesn't know, it still answers, and sounds sure. A confident wrong answer is called a **hallucination**.

## Next problem

You put an LLM behind Simform's HR chat. Leo from Support tries it, and it goes wrong in three different ways.
