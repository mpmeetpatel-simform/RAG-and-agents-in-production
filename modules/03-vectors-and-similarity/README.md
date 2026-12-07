# Meaning as numbers

> Turn meaning into numbers, then measure how close two meanings are.

To find the right page, search must match **meaning**, not letters.

## Embeddings

**Problem:** Ctrl+F matches letters. “vacation days” never finds “annual leave”.

> GPS: two cafés on the same street have close coordinates, though their names share no letters.

An **embedding model** turns a text into a list of numbers, called a **vector**. Texts that mean similar things get similar numbers. Ours runs on your Mac, next to the small LLM, and gives **2,560 numbers** per text.

```viz
meaning-map
```

**Real:** “vacation days” lands next to “annual leave”, far from “parking rules”.

**Build it:** step 01

## How close? Three ways

**Problem:** each text is now an arrow. Which arrow is closest to the question's?

Take a = [3, 4], b = [4, 3], and c = [6, 8] (same direction as a, twice as long):

| | How it's worked out | a vs b | a vs c | Closer means |
|---|---|---|---|---|
| **Dot product** | multiply pairs, add up | 24 | 50 | bigger |
| **Cosine** | dot product ÷ both lengths | 0.96 | 1.00 | bigger (1 = same) |
| **Euclidean** | a ruler between the tips | 1.41 | 5 | smaller (0 = same) |

- **Dot product** counts direction and length: a long text can win just for being long.
- **Cosine** counts direction only: are they about the same thing?
- **Euclidean** counts how far apart the points are.

```viz
measure-uses
```

Our model's arrows all have length 1, so all three give the same order. We use **cosine**: it stays right even if they didn't.

**Build it:** steps 02–03

## Search: compare with everything

**Problem:** we can compare two texts. Search needs the best few out of thousands.

The simplest search: compare the question with every piece of text, sort, keep the top few.

```viz
scan
```

**Real:** “can I park my electric car?” → the parking rule and the charger sentence (both 0.76). Everything else: 0.45 or less.

**Build it:** step 04

## Next problem

Twenty sentences in a file isn't a company. Acme's knowledge is in PDFs, Word files and spreadsheets, and people want an answer with a source, not a score.
