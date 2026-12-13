# Vectors: how computers compare things

> Amazon can't read your mind. It turns what you want, and every laptop, into numbers, and compares the numbers. SimAI will too.

**Simform all-hands.** The CTO, Arjun, announces **SimAI**: ask anything about Simform, get an answer with its source.

- **Priya** (HR) goes first: her team answers leave questions 50 times a week.
- **Leo** (Support) tests it: “How many vacation days do I get?”
- **You** build it, starting from zero.

**How can a computer know “vacation days” means “annual leave”?** The same way Amazon knows which laptop to show you.

## The laptop shop

**Amazon can't read minds. It reads numbers: every laptop gets three scores, 0 to 10. Then three people walk in.**

```viz
laptop-shop
```

- A laptop is a list of numbers: Gamer Pro = `[10, 8, 2]` (gaming, battery, lightweight). That list is a **vector**.
- **Person A** strongly likes gaming. **Person B** wants something similar to the Gamer Pro. **Person C** wants exactly `[10, 8, 2]`.
- Three different wishes, so three different ways to compare.

## Person A: strongly likes something → dot product

**“I love gaming. The more power, the better.” Gamer Pro `[10, 8, 2]` or Gamer Lite `[5, 4, 1]`?**

```viz
laptop-dot
```

- Multiply feature by feature, add up: Gamer Pro **168**, Gamer Lite **84**.
- Same balance, but Gamer Pro has twice the power, so it scores twice as high. More = better.
- Cosine would call them a tie: it can't see strength. Dot product = **scoring**.

## Person B: looks for something similar → cosine

**“I like the Gamer Pro `[10, 8, 2]`. Show me laptops like it.”**

```viz
laptop-cosine
```

- Gamer Lite `[5, 4, 1]` is half the size, but the same shares: 50% gaming, 40% battery, 10% light. Cosine = **1**.
- Dot product would pick Maxed-out `[10, 10, 10]`, just because its numbers are bigger.
- Cosine = **comparing direction**: the same pattern, whatever the size.

## Person C: wants exactly this → distance

**“I need exactly gaming 10, battery 8, lightweight 2.” Which laptop is closest?**

```viz
laptop-distance
```

- Gap on each feature, squared, added up, square-rooted: Gamer Pro **0**, All-rounder **1.41**, Maxed-out **8.25**, Travel slim **11.75**.
- Dot product would pick Maxed-out again: too much is a miss for Person C.
- Distance = **measuring closeness**: 0 means exactly what was asked for.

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
- Real models **learn** about 1,000 numbers per word, from text (chapter 2).

## SimAI: Which page answers Leo?

**Leo's question is one line. The handbook's pages are long. Which measure finds the right page?**

```viz
simai-pick
```

- Make the pages longer or shorter, then try each measure. Which one always finds the leave page?
- Whichever it is, it's how SimAI will find “annual leave” for “vacation days” (chapter 4).

## SimAI so far, and the next problem

```viz
simai 1
```

SimAI can compare words, but it can't **write a reply**. And “**leave**” means time off *or* going home, with one vector. Next: the LLM.
