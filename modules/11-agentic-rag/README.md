# Agentic RAG

> When one search can't answer: let the model look something up, read it, and decide what to look up next.

The CEO asks: “The department with the most sick days per person in Q1: who leads it, and when does it meet?”

## One search isn't enough

**Problem:** so far we search **once**, then answer.

One search finds the sick-days sheet and some team pages. Missing: the head count per department. And the model would have to divide in its head, which LLMs do badly.

> A vending machine gives what's behind B4. A research assistant looks something up, reads it, and decides what to look up next.

The real answer: **Support** (1.05 days per person), led by **Leo Costa**, meeting **Tuesday 09:00**.

**Build it:** step 01

## Split the question

**Problem:** “How many vacation days do I get, and is there money for a desk?” is two questions.

Ask the model to split it, then search each part.

```viz
question-tools split
```

**Build it:** step 02

## Tools

**Problem:** “highest per person” needs maths, not text.

Load spreadsheets into Postgres and let SQL do the maths.

A **tool** is a function the model may ask for. The model writes the input; **our code** runs it:

- **search_documents:** chapter 9's search.
- **run_sql:** one read-only query on this company's spreadsheets.

> A key to one filing cabinet, read-only. Not the master key.

The model writes the SQL, so we don't trust it:

| It tries | Result |
|---|---|
| delete a table | refused |
| read another company | refused |
| two queries at once | refused |

**Build it:** steps 03–04

## The agent

**Problem:** what to look up next depends on what came back.

An **agent** is an LLM in a loop: each turn it calls a tool or writes the answer. After 8 turns, it must answer.

```viz
agent
```

**Real:** SQL → Support → “Who leads Support?” → “When does Support meet?” → the answer, with sources.

**Build it:** step 05

## Together or in order

**Problem:** some parts depend on each other; some don't.

- **Independent** (hotel limit + vacation days): search at once. **262 ms → 159 ms**.
- **Dependent** (the CEO's question): one after another. The only way.

**Build it:** step 06

## When not to use it

**Problem:** every turn is a full LLM call.

A simple question: **1 call** without an agent, at least **2** with one. Use an agent only for questions that need several steps or exact numbers.

Check the answer, the path (did it use SQL for numbers?), and that it says “I don't know” instead of going in circles.

**Build it:** step 07

## The whole picture

Play **Simple question**, **Several steps**, **Independent parts** and **Going in circles**:

```viz
arch agentic
```

And everything it runs on, from chapter 1 to here:

```viz
stack 11
```

You started with a model that guesses the next word. You built a system that reads a company's files, keeps them current and separate, finds the right passage in milliseconds, answers with sources, proves every change with numbers, and plans its own lookups.
