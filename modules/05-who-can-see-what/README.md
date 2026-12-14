# Who can see what

> SimAI now reads every file at Simform, payslips too. It must only use what the person asking may see.

## Aman asks for his salary

```viz
leak
```

- SimAI reads the pages **closest to the question**. It never asks **who** is asking.

Meera (Security) switches SimAI off: **“SimAI must never know more than the person asking.”**

## Just tell it not to?

```viz
one-prompt
```

- If the LLM reads it, it can say it. So: **don't let it read it.**

## Who may open what

> Like office doors: your badge opens a door, or it doesn't.

```viz
keycards
```

- A file with no list? **No one** opens it. Missing means no.

## When do we check?

> A librarian brings you 5 books, then takes 2 away. You wanted 5.

```viz
where-to-check
```

## How Qdrant does it

**The list goes in with each chunk. The filter goes out with each question.**

```viz
qdrant-how
```

## What if the code forgets?

> A sign says “badges only”. A guard checks every badge.

```viz
forgot-filter
```

## How Postgres + pgvector does it

**Postgres** is a widely used database. You ask it things in **SQL**. **pgvector** adds vectors to it, so one database holds the chunks, their lists and their vectors.

**The same idea in SQL:** a `WHERE` (SQL's filter) and the vector search, in one query.

```viz
postgres-how
```

## How the database checks itself

**Row-level security: the WHERE that Postgres adds on its own.**

```viz
rls-how
```

- In production, keep both: the WHERE (or filter) in the code, and the rule in the database.

## Meera's test

```viz
meeras-test
```

| | Means | Measures | Reads as |
|---|---|---|---|
| **Leaks** | Someone got a page they may not see | leaks ÷ questions that should find nothing | must be **0** |
| **Found in top 5** | People still get what they *may* see | found ÷ questions they may ask | stays at **1.00** |

The full test (step file 05) asks 14 questions. **v2** leaks on all 6 that should find nothing. **v3** on none, and found stays **1.00**.

**v3** also knows **who** is asking. When Lena asks “What is my salary?” and none of her files has it, SimAI says so plainly: “I found nothing about your salary in the files you can open.”

## SimAI so far, and the next problem

```viz
simai 5
```

SimAI is back on: **v3**. Then Sam, who runs Engineering, asks: “Who on my team is off next week? Does it clash with the release?” SimAI runs **one** search and answers from whatever comes back. But the answer needs **three** lookups: who is on his team, who is off, and when the release is.
