# Basic RAG

> Leo asks “How many vacation days do I get?”. Build the thing that answers “25 days [1]” from Simform's 60 files.

Priya says yes: build it. You now know every piece. This chapter puts them together into one working system. Press **Next** on each picture.

## The whole flow

Before the details, here's the whole thing in one picture.

> **Everyday example:** a library. Once, a librarian reads every new book, files it, and writes an index card. Then, every time someone asks a question, they check the cards and hand over the right book.

```viz
rag-flow
```

- **Once per file:** read it, cut it into pieces, embed each piece.
- **Every question:** embed it, find the nearest pieces, put them in the prompt, and the LLM answers.

## ① Read

Simform's files come in many formats. Each one has to become plain text first.

```viz
read-files
```

- Each kind of file needs its own reader: Word, PDF, web page, spreadsheet.
- Keep the useful text and the **headings**. Drop the junk, like page numbers and menus.
- A scanned PDF is only a picture of text. **OCR** (software that reads letters in a picture) turns it into text.

## ② Cut

A whole file covers many topics. If it gets one vector, that vector is a blur of all of them.

> **Everyday example:** a recipe book. You don't look up “the whole book”, you look up one recipe.

```viz
cut-page
```

- Cut each file into small pieces called **chunks**, one topic each.
- The best place to cut is at the **headings**, where the author already split the topics.

## ③ Find

Every chunk's vector is saved, so it never has to be made again. Then each question is compared with all of them.

```viz
find-nearest
```

- Each chunk is a **dot** on a map of meaning. Leo's question is the **★**.
- The **5 nearest dots** are the chunks most likely to answer him.
- The vectors are kept in **Qdrant**, a **vector database**: a database built to store vectors and find the nearest ones fast.

## ④ Answer

The 5 chunks and the question go to the LLM together, with a few rules.

```viz
prompt-blocks
```

- The prompt is **rules + numbered sources + the question**. The LLM sees nothing else.
- The rules tell it to answer **only** from the sources, to cite them like **[1]**, and to say **“I don't know”** if the answer isn't there.
- Turn a rule off and see what goes wrong.

## Next problem

Then Legal uploads 3,000 files at once. The page freezes, and 40 minutes later it times out. Which files made it in? Nobody knows.
