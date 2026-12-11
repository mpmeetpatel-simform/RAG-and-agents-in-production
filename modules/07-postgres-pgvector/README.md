# PostgreSQL + pgvector

> Why the vectors live next to the data they belong to.

“Shouldn't vectors live in a vector database?” Answer it with the jobs Simform actually runs.

## One system or two?

**Problem:** a vector never travels alone. It has a file, an owner, a version, and people who may read it.

> A shop puts the price on the product's label, not in a second notebook someone must keep in sync.

- **Vector database** (Pinecone, Qdrant, …): fast vector search, but owners and versions must be **copied in** and kept in sync.
- **Postgres + pgvector:** text, owner, version and vector in **one row**.

```viz
vector-db
```

| | Postgres + pgvector | Vector database |
|---|---|---|
| Filters, permissions | plain SQL | copied data |
| Update, delete | one step | two systems that can drift |
| Size | tens of millions | billions |
| To run | the database you have | one more service |

Pick a vector database only at hundreds of millions of vectors. Simform isn't there.

## Close, in SQL

**Problem:** chapter 3's three measures must be written in SQL.

| Operator | Is |
|---|---|
| `<=>` | cosine distance |
| `<->` | Euclidean distance |
| `<#>` | dot product (negative) |

All three: **smaller = closer**. On our vectors they give the same order. We use `<=>`.

**Build it:** step 02

## One query does it all

**Problem:** a real search mixes meaning, company, role and version. With two systems, that's two queries and glue code.

```sql
select path, heading
from chunks join documents on …
where tenant = 'simform'          -- company
  and groups match             -- role
  and status = 'current'       -- latest version
order by embedding <=> $1      -- meaning
limit 5;
```

**Real:** “What is the hotel limit when travelling?” → expense policy › Hotels first, in ~160 ms.

**But:** Postgres's plan says **Seq Scan**: it measured the question against every chunk.

**Build it:** steps 01, 03

## Everything in one database

The whole database, live: tables, links between them (→), and the indexes that make search fast (⚡).

```viz
db 07-documents-chunks-ingest_files
```

**Build it:** step 01

## The whole picture

Play **Delete a file** and **Update a file** to watch the rows: a file and its pieces change together, in one transaction. Then play **With a separate vector DB** to see where two systems drift:

```viz
arch postgres
```

## Next problem

Reading every chunk takes 15 ms at 2,898 chunks. Customers will bring millions, and it will take seconds. How do you search without reading everything, and still find the right answer?
