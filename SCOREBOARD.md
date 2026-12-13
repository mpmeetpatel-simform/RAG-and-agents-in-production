# Scoreboard

The same test questions after every change. Written by `lib/eval.ts`.

| Date | Chapter | Setup | recall@5 | hit@1 | MRR | Correct | p95 |
|---|---|---|---|---|---|---|---|
| 2026-12-07 02:13 | 4 | Chunks by headings (in memory) | 0.97 | 0.79 | 0.86 |  | 68 ms |
| 2026-12-07 07:45 | 4 | Postgres + pgvector (dense) | 0.95 | 0.84 | 0.89 |  | 114 ms |
| 2026-12-13 18:22 | 6 | Qdrant, no filter (v2) · leaks 6 of 6 | 1.00 | 0.75 | 0.82 |  | 9 ms |
| 2026-12-13 18:22 | 6 | Qdrant, filter inside the search · leaks 0 of 6 | 1.00 | 0.75 | 0.82 |  | 5 ms |
| 2026-12-13 18:22 | 6 | Postgres as simai_chat, code forgot the filter · leaks 0 of 6 | 1.00 | 0.75 | 0.82 |  | 51 ms |
| 2026-12-13 18:22 | 6 | Postgres as simai_chat, filter + guard (v3) · leaks 0 of 6 | 1.00 | 0.75 | 0.82 |  | 6 ms |
