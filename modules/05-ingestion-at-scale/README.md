# Ingestion at scale

> From 60 files to thousands: take the order now, do the work later, never lose a file.

Legal uploads 3,000 files. The page freezes. After 40 minutes it times out. Some files are in, some aren't, and nobody can say which.

## Take the order, cook later

**Problem:** one file takes seconds. 3,000 files inside one web request can only time out.

> A waiter pins your order on the rail and goes to the next table. The kitchen cooks at its own pace.

So the upload only **writes down** the work and answers at once:

- **Job:** one piece of work, like “read leave-policy.docx”.
- **Queue:** the waiting jobs, kept in **Redis** so they survive a restart.
- **Worker:** a program that takes jobs and does them.

```viz
kitchen
```

If a job fails, it is **retried** after 1 s, then 2 s. After 3 tries it is set aside, so one broken file doesn't stop the other 2,999.

**Build it:** steps 01–05

## The real queues

**Problem:** where do the jobs actually wait?

They wait in **Redis**, a small database that runs next to Postgres. **BullMQ** is the library that runs queues on it. Run step 05 and watch jobs move from waiting to done:

```viz
queues
```

**Build it:** step 05

## Stations

**Problem:** one worker does everything. While it reads a PDF, the embedding model sits idle.

> A car factory: each station does one job, and the slow station gets more people.

Measure first. For a typical file: reading ~0.1 ms, **embedding ~170 ms**, saving ~8 ms. Embedding is the slow station.

```viz
assembly
```

So send it chunks in batches. **Throughput** = how many chunks get done per second. One at a time: **8.7/s**. Batches of 32: **11.3/s**.

**Build it:** steps 06–12

## Safe to crash, safe to repeat

**Problem:** a worker crashes halfway. Which files are done? Does a retry make copies?

Three rules:

- **A status row per file:** queued → reading → embedding → done (or failed, with the error).
- **One job per file:** the same file queued twice is one job.
- **Save all or nothing:** delete the old chunks and insert the new ones together, so a crash never leaves half a file.

**Real:** step 13 kills a worker halfway through 40 files and starts another. Every file ends up saved **exactly once**.

**Build it:** steps 08, 10–11, 13

## The status table

The real tables: `ingest_files` (one row per file, its stage and last error), `documents` and `chunks` (text and its 2,560 numbers). Click one to see its rows.

```viz
db 05-ingest_files-documents-chunks
```

**Build it:** step 08

## Updates and deletes

**Problem:** HR changes parental leave from 12 to 20 weeks. Re-reading the file makes a second copy, and the assistant sometimes still says 12.

> Wikipedia keeps old versions of a page, but shows you the latest.

- **Only re-embed what changed.** Same text, same numbers: reuse them.
- **Keep versions.** Search reads only the **current** one.
- **Deletes reach search.** A removed file takes its chunks with it.

```viz
versions
```

**Build it:** steps 14–17

## The real versions

**Problem:** what does an update actually leave in the database?

Both versions of the real policy, chunk by chunk, with their numbers:

```viz
doc-versions
```

**Build it:** steps 15–16

## The whole system

**Problem:** and with 2,000 more files, is search still as good?

Play **Worker crashes**, **File changed** and **File deleted**:

```viz
arch ingest
```

**Measure it:** recall@5 fell from **0.95** to **0.90**. Thousands of meeting notes now compete with the policies. More data made search worse; chapters 8 and 9 win it back.

## Next problem

Simform sells the assistant to Globex and Initech, in the same database. Day two: a Globex employee asks about salary bands and gets Simform's HR-only spreadsheet.
