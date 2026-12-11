# Search by meaning

> Leo asks “How many days off do I get?”. The handbook calls it “annual leave”. Different words, same meaning. Search has to see that.

Leo’s answer is in the handbook, but written in other words. Search that matches letters can’t find it (chapter 1). This chapter teaches the computer to compare **meaning**, in three steps:

1. Turn each text into a vector: a list of numbers.
2. Measure how close two vectors are.
3. Compare Leo’s question with every sentence, and keep the closest.

Press **Next** on each picture.

## Step 1: turn a text into numbers

An **embedding model** is a program: text goes in, a vector comes out. Doing that is called **embedding** the text.

> **Everyday example:** the nutrition label on food. Every dish gets the same few numbers (calories, sugar, salt), so you can compare a pizza and a salad without tasting them.

```viz
text-vector
```

- Texts that **mean** the same thing get **similar numbers**, even with different words.
- Every text gets the **same count** of numbers, short or long. Ours gives **2,560**.

## Step 2: how close?

Chapter 1 used the angle to compare two vectors. There are two other common ways. Here are all three.

> **Everyday example:** two people's houses. Are they in the same direction from the city centre? How far apart are they? Different questions, different answers.

```viz
measures
```

- **Cosine**: only the direction counts. 1 = same direction.
- **Dot product**: direction and length together. Longer arrows score higher.
- **Euclidean distance**: how far apart the tips of the arrows are. Smaller = closer.
- Our model makes every vector the same length (1), so all three give the same ranking. We use **cosine**.

## Step 3: compare with everything

Now put it together: find the sentences in Simform's handbook that are closest to Leo's question.

```viz
search-all
```

- **Ahead of time:** embed every sentence **once** and keep the vectors.
- **When Leo asks:** embed his question the same way.
- **Compare** it with every sentence, **sort** by score, and keep the **top few**. Those go to the LLM.

## Next problem

Twenty sentences isn't a company. Simform's knowledge is in 60 files: PDFs, Word files and spreadsheets. And Leo wants an answer he can trust, with a source, not a list of scores.
