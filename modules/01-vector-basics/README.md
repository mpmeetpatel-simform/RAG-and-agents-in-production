# Vectors: how computers compare things

### The problem: same meaning, different words

> People ask in their own words. Simform's files use other words. SimAI must still find the answer.

**Simform all-hands.** Arjun (CTO) announces **SimAI**: ask anything about Simform, get the answer with its source. Priya's HR team goes first; Leo (Support) tests it.

```viz
the-goal
```

**What we want:** SimAI finds the answer by **meaning**, not by matching words.

## What a vector looks like

```viz
vector-anatomy
```

## The laptop shop

**Amazon can't read minds. It reads numbers: every laptop gets three scores, 0 to 10. Then three people walk in.**

```viz
laptop-shop
```

- Now three scores per laptop: Gamer Pro = `[10, 8, 2]` (gaming, battery, lightweight). A vector of 3 numbers. (SimAI's vectors have 2,560.)
- **Person A** strongly likes gaming. **Person B** wants something similar to the Gamer Pro. **Person C** wants exactly `[10, 8, 2]`.
- Three different wishes, so three different ways to compare.

## Person A: strongly likes something

**“I love gaming. The more power, the better.” Gamer Pro `[10, 8, 2]` or Gamer Lite `[5, 4, 1]`?**

```viz
laptop-dot
```

## Person B: looks for something similar

**“I like the Gamer Pro `[10, 8, 2]`. Show me laptops like it.”**

```viz
laptop-cosine
```

## Person C: wants exactly this

**“I need exactly gaming 10, battery 8, lightweight 2.” Which laptop is closest?**

```viz
laptop-distance
```

## Which one, when?

**The easiest way to tell them apart.**

```viz
which-one
```

- Strongly likes something → **dot product** (scoring). Looks for similar → **cosine** (comparing direction). Wants exactly this → **distance** (measuring closeness).
- Real systems combine them: cosine to find candidate products, then a dot-product score plus business factors (price, stock, reviews) to rank them.

*These are possible ways to design a recommendation system, not a claim that Amazon uses these exact three calculations for laptops. The scores are made up to show the idea; the maths on them is real.*

## Words as numbers

**Back to SimAI. Leo writes “vacation”, the handbook says “leave”. Can words get scores too?**

```viz
word-map
```

- Score words like laptops: about time off? about money? (Two scores, so they fit on a map.)
- “vacation” and “leave” have the same mix, with no letters in common.
- Real models **learn** about 1,000 numbers per word, from text (chapter 3 uses them).

## SimAI: Which page answers Leo?

**Leo's question is one line. The handbook's pages are long. Which measure finds the right page?**

```viz
simai-pick
```

- Make the pages longer or shorter, then try each measure. Which one always finds the leave page?
- Whichever it is, it's how SimAI will find “annual leave” for “vacation days” (chapter 3).

## SimAI so far, and the next problem

```viz
simai 1
```

SimAI can compare words, but it can't **write a reply**. Next: the LLM.
