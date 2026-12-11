# Benchmarks

Same measurement, every change. Written by `lib/bench.ts`.

| Date | Chapter | What | Setup | p50 | p95 | Runs |
|---|---|---|---|---|---|---|
| 2026-12-06 15:18 | 5 | ingest: parse | per file, Simform docs | 0.1 ms | 12 ms | 30 |
| 2026-12-06 15:18 | 5 | ingest: chunk | per file, Simform docs | 0.0 ms | 0.0 ms | 30 |
| 2026-12-06 15:18 | 5 | ingest: embed | per file, Simform docs | 169 ms | 318 ms | 30 |
| 2026-12-06 15:18 | 5 | ingest: save | per file, Simform docs | 7.8 ms | 18 ms | 30 |
| 2026-12-06 15:18 | 8 | search: database query | exact, 6094 chunks | 17 ms | 17 ms | 183 |
| 2026-12-06 15:19 | 8 | search: database query | exact, 6094 chunks | 16 ms | 17 ms | 61 |
| 2026-12-06 15:19 | 8 | search: database query | HNSW halfvec, 6094 chunks | 1.0 ms | 1.2 ms | 61 |
| 2026-12-06 19:10 | 8 | search: embed question | qwen3-embedding-4b | 42 ms | 77 ms | 25 |
| 2026-12-06 19:10 | 8 | search: embed question | qwen3-embedding-0.6b | 7.7 ms | 9.6 ms | 25 |
| 2026-12-06 20:20 | 8 | search: database query | exact, 2898 chunks | 15 ms | 17 ms | 183 |
| 2026-12-06 20:20 | 8 | search: embed question | qwen3-embedding-4b | 51 ms | 57 ms | 183 |
| 2026-12-06 20:20 | 8 | search under load | 1 at once | 85 ms | 107 ms | 64 |
| 2026-12-06 20:20 | 8 | search under load | 4 at once | 198 ms | 245 ms | 64 |
| 2026-12-06 20:20 | 8 | search under load | 16 at once | 641 ms | 700 ms | 64 |
| 2026-12-06 20:21 | 9 | search + rerank | 10 candidates | 445 ms | 552 ms | 61 |
| 2026-12-06 20:22 | 9 | search + rerank | 20 candidates | 778 ms | 1.10 s | 61 |
| 2026-12-06 20:24 | 9 | search + rerank | 50 candidates | 1.80 s | 2.10 s | 61 |
| 2026-12-07 03:40 | 8 | search: database query | exact, 2898 chunks | 15 ms | 16 ms | 61 |
| 2026-12-07 03:40 | 8 | search: database query | HNSW halfvec, 2898 chunks | 1.6 ms | 2.0 ms | 61 |
