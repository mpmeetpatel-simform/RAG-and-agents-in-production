# Vectors: the basics

> A computer can't tell that “days off” means “annual leave”. It only does arithmetic. So meaning has to become numbers.

You work at **Simform**, a company of 400 people. **Priya** runs HR. Her team answers the same questions all day, so she asks you to make the intranet answer them. Everything in this course is built on one idea: turning words into numbers. This chapter is that idea, from zero. Press **Next** on each picture.

## The problem: search matches letters

**Leo** from Support wants to know how many days off he gets. He types his question into the intranet search box.

```viz
match-letters
```

- Search looks for the **same letters**. It has no idea what words **mean**.
- “days off” and “annual leave” mean the same thing, but share no letters, so search can't connect them.

## Computers only understand numbers

A computer can add, subtract and compare numbers. That's all. To work with words, each word has to become numbers first. Let's try the obvious ways.

```viz
word-ids
```

- Giving each word **one number** fails: the numbers are just an order, and say nothing about meaning.
- Giving each word a **list with a single 1** (called **one-hot**) fails too: every word is equally different from every other.
- What we need: a **short list of numbers** for each word, where words that mean the same get **similar numbers**.

## What a vector is

> **Everyday example:** “walk 3 blocks east and 2 blocks north” is two numbers, [3, 2]. Those two numbers tell you exactly where you end up. That's a vector.

```viz
vector-basics
```

- A **vector** is just a **list of numbers**, in a fixed order, like [3, 2].
- Its **dimension** is how many numbers are in the list. [3, 2] has dimension 2.
- With 2 numbers you can draw it as an **arrow**. Every arrow has a **length** (how long) and a **direction** (which way it points).
- A colour is also a vector: [red, green, blue]. Similar colours have similar numbers. Words will work the same way.
- A computer keeps each number in **4 bytes** of memory. 1,024 numbers take 4,096 bytes.

## Words as vectors

> **Everyday example:** you can guess a stranger's job from the people they spend time with. Words are the same: you can guess what a word means from the words around it.

```viz
word-scores
```

- Give each word a few scores (how much is it about time off? about money?). Its list of scores is its **vector**.
- Scoring every word by hand is impossible, so computers **learn** the numbers by reading billions of sentences.
- Words that appear in the **same kinds of sentences** end up with **similar vectors**.
- Real word vectors have hundreds or thousands of numbers. The numbers have no names: only the computer knows what each one stands for.

## How close? The angle

> **Everyday example:** two people pointing the same way are looking at the same thing, even if one arm is longer. Only the direction matters.

```viz
vector-space
```

- Words with similar meaning have vectors that **point the same way**.
- **Cosine similarity** is a score for how much two arrows point the same way: **1** = same direction, **0** = unrelated, **−1** = opposite.
- Length doesn't count, only direction.

## Next problem

One word gets one vector. But Leo can ask “How much **leave** do I have?” (time off) and also “Can I **leave** early on Friday?” (go home). Same word, two meanings, and only one vector. The numbers for a word need to depend on the sentence around it. An LLM does exactly that, and the next chapter opens one up.
