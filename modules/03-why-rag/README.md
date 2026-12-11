# Where it falls short, and the fix

> An LLM behind Simform's HR chat fails in three ways. One idea fixes all three.

You connect an LLM to Simform's HR chat. Leo from Support tests it with real questions. Each time you send the model something, that's a **request**, and the text you send is called the **prompt**. Press **Next** on each picture.

## It forgets

Leo tells the chat his name, then asks a second question.

> **Everyday example:** a call centre where every call reaches a new person. If you want them to know what you said before, you have to say it all again.

```viz
stateless
```

- The model **remembers nothing** between requests. This is called being **stateless**.
- So chat apps send the **whole conversation**, every time.

## It can only read so much

Now Leo wants answers from Simform's files. Why not just send all of them with every question?

> **Everyday example:** a desk only fits so many papers. Put more on it and the oldest ones fall off the edge.

```viz
window
```

- The **context window** is the most tokens the model can read in one request.
- Past it, things get cut. Simform's files don't even fit all at once.

## It never read Simform's files

Leo asks about Simform's parental leave.

> **Everyday example:** a new hire who read every book in the library, but never Simform's handbook. Ask them about Simform and they'll guess.

```viz
cutoff
```

- The model learned from **public** text, up to a certain date. Then it stopped learning.
- Simform's files are **private**, so it never saw them. It answers anyway, with a guess.

## Three ways to fix it

There are three common fixes. Here's how they compare.

```viz
needs
```

- **Fine-tune** = train the model a little more, on your own text. Good for style, bad for facts that change.
- **Paste everything** = send all the files with every question. Too big, and expensive.
- **Look it up** = find the one right page and send just that. This one wins.

## RAG: look it up, then answer

Looking it up first has a name: **RAG**.

> **Everyday example:** an open-book exam. You don't memorise the book; you find the right page, then write your answer from it.

```viz
open-book
```

- **RAG** = retrieval-augmented generation. Three steps: **retrieve** (find the page), **augment** (add it to the prompt), **generate** (the model writes the answer).
- The answer points to its source, like **[1]**, so people can check it.
- RAG is only as good as the page it finds.

## Next problem

To look things up, you must find the right page. But Leo writes “days off”, and the handbook says “annual leave”. Chapter 1 gave single words vectors. Now a whole question and a whole page need to be compared by meaning.
