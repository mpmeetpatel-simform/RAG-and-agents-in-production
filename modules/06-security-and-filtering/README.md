# Security and filtering

> Every search is filtered by who is asking, and the database refuses when the code forgets.

Globex asks: “What are the salary bands for a senior engineer?” The top result is Simform's HR-only salary spreadsheet.

## Search doesn't know who's asking

**Problem:** search returns the closest chunks, whoever asks.

Label every chunk with:

- **tenant:** which company owns it, like `globex`.
- **groups:** who may read it, like `{hr}`. Empty = everyone.

Then every search adds a filter:

```sql
where tenant = 'globex'
  and (groups is empty or groups overlap my groups)
```

```viz
who-sees
```

The **server** decides who is asking, from the login. Never trust what the browser sends.

**Real:** without the filter, 4 of the 5 results belong to Simform. With it, a Globex employee gets Globex's policies; Globex HR gets Globex's salary sheet first.

**Build it:** steps 01–02

## A lock, not a sign

**Problem:** someone writes a new query and forgets the filter. That's a data breach.

> An apartment building: your key opens only your flat, even if you try the wrong door.

**Row-level security** makes Postgres add the filter to every query, written or not. The app says who is asking; the database does the rest.

```viz
rls
```

One catch: the table's owner skips the lock. So searches log in as a limited user, `rag_reader`.

A leak is silent until a customer finds it. So a **leak test** asks tricky questions as every company and role on every build, and fails if anyone sees a row they shouldn't.

**Build it:** steps 03–04

## The locked table

The real `chunks` table now: every row has its company and groups, and a lock (RLS).

```viz
db 06-chunks-documents
```

## How separate?

**Problem:** one shared table is cheapest. Is it separate enough?

| Setup | Kept apart by | Good for |
|---|---|---|
| One table + lock | rows | many small customers (Simform) |
| Tables per customer | tables | tens of bigger customers |
| Database per customer | everything | a few with strict contracts |

## Next problem

The team lead asks: “Shouldn't vectors live in a real vector database?” Is Postgres the right home?
