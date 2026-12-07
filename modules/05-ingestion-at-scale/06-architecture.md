# The design on one page

Read this before running anything: it's the whole ingestion system.

```
            enqueueFiles()                        Redis                              Postgres
 files ──▶ hash each file ──▶ skip if unchanged ──▶ parse queue ──▶ parse workers (×4, CPU)
                                                                       │ parseFile + chunk
                                                                       ▼
                                                    embed queue ──▶ embed workers (×2, model server)
                                                                       │ embed (batches of 32) + saveDocument
                                                                       ▼
                                                              documents, chunks
                         ingest_files: one row per file: queued → parsing → embedding → done | empty | failed
```

The code is in `lib/pipeline.ts` (about 100 lines). Long-running workers: `node app/worker.ts`.

Rules that keep it correct:

1. **Job id = hash(path + content).** The same file queued twice is one job.
2. **saveDocument replaces in one transaction.** A retried job never duplicates chunks.
3. **Retries with backoff, then `failed`.** One bad file never stops the others.
4. **Locks expire.** If a worker dies mid-job, another worker takes the job after about 15 seconds.
