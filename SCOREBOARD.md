# Scoreboard

The same test questions after every change. Written by `lib/eval.ts`.

| Date | Chapter | Setup | recall@5 | hit@1 | MRR | Correct | p95 |
|---|---|---|---|---|---|---|---|
| 2026-12-06 14:28 | 3 | In memory, md/txt only (26 q) | 0.96 | 0.85 | 0.89 |  | 45 ms |
| 2026-12-06 14:28 | 10 | + query prefix (26 q) | 0.96 | 0.81 | 0.88 |  | 107 ms |
| 2026-12-06 15:18 | 5 | Dense, 2060 docs | 0.90 | 0.75 | 0.81 |  | 85 ms |
| 2026-12-06 15:19 | 8 | HNSW index (first try), 6094 chunks | 0.80 | 0.67 | 0.73 |  | 47 ms |
| 2026-12-06 15:19 | 8 | HNSW, boilerplate removed, 2882 chunks | 0.93 | 0.79 | 0.85 |  | 71 ms |
| 2026-12-06 15:19 | 8 | HNSW, ef_search 200, 2882 chunks | 0.93 | 0.79 | 0.85 |  | 68 ms |
| 2026-12-06 15:23 | 9 | Dense, text only (61 q) | 0.93 | 0.79 | 0.84 |  | 68 ms |
| 2026-12-06 15:23 | 9 | Hybrid + reranker, text only (61 q) | 1.00 | 0.93 | 0.97 |  | 479 ms |
| 2026-12-06 15:28 | 9 | Dense, header + text (61 q) | 0.95 | 0.84 | 0.89 |  | 67 ms |
| 2026-12-06 15:28 | 9 | Hybrid + reranker, header + text (61 q) | 1.00 | 0.92 | 0.96 |  | 551 ms |
| 2026-12-06 19:10 | 8 | Small model (0.6B), exact | 0.89 | 0.72 | 0.79 |  | 34 ms |
| 2026-12-06 20:18 | 3 | In memory, md/txt only (29 q) | 0.93 | 0.79 | 0.85 |  | 83 ms |
| 2026-12-06 20:19 | 10 | + query prefix (29 q) | 0.90 | 0.76 | 0.83 |  | 155 ms |
| 2026-12-06 20:20 | 8 | HNSW, ef_search 200, 2898 chunks | 0.95 | 0.79 | 0.86 |  | 106 ms |
| 2026-12-06 20:21 | 8 | Exact, first 1,024 numbers | 0.93 | 0.79 | 0.85 |  | 115 ms |
| 2026-12-06 20:21 | 9 | Dense, per tenant | 0.95 | 0.84 | 0.89 |  | 117 ms |
| 2026-12-06 20:21 | 9 | Keyword only (BM25) | 0.90 | 0.57 | 0.71 |  | 8 ms |
| 2026-12-06 20:21 | 9 | Hybrid (dense + BM25, RRF) | 1.00 | 0.77 | 0.87 |  | 99 ms |
| 2026-12-06 20:25 | 9 | Hybrid + reranker (top 20) | 1.00 | 0.92 | 0.96 |  | 899 ms |
| 2026-12-07 02:13 | 4 | Chunks by headings (in memory) | 0.97 | 0.79 | 0.86 |  | 68 ms |
| 2026-12-07 07:29 | 10 | Release check: hybrid + reranker + headers (61 q) | 1.00 | 0.92 | 0.96 |  | 1103 ms |
| 2026-12-07 07:37 | 10 | Hybrid + reranker + multi-query | 1.00 | 0.89 | 0.94 |  | 8952 ms |
| 2026-12-07 07:41 | 10 | Hybrid + reranker + HyDE | 1.00 | 0.80 | 0.89 |  | 5389 ms |
| 2026-12-07 07:45 | 4 | Postgres + pgvector (dense) | 0.95 | 0.84 | 0.89 |  | 114 ms |
