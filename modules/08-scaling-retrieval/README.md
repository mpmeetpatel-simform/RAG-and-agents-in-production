# Scaling retrieval

> Search without reading every row, and prove you didn't lose the right answer.

Today every question is compared with every chunk. At 2,898 chunks: 15 ms. At 3 million: seconds.

## Measure first

**Problem:** “it feels slow” isn't a number, and one timing lies.

Run the same search 30 times, sort the times, read two of them:

- **p50:** half the searches are faster than this. **Measures** the normal wait.
- **p95:** 95 of 100 are faster than this. **Measures** the slow waits people complain about.

> A supermarket watches its slowest customers, not the average one.

```viz
percentiles
```

**Real:** turning the question into numbers: **51 ms**. The database search: **15 ms**, and that part grows with data.

**Build it:** steps 01–02

## HNSW: hop, don't read everything

**Problem:** the exact top 5 means comparing with every row. No shortcut.

So accept *almost* exact. An **index** reads a tiny part of the rows and nearly always finds the same top results. One more number keeps it honest:

- **Recall vs exact:** of the true top 10, how many the index also found. 1.0 = all of them. **Measures** what the shortcut costs.

> Directions: motorway to the right town, then local streets. You don't drive every street in the country.

**HNSW** links each chunk to its nearest neighbours. A search hops to whichever neighbour is closer to the question, until nothing is closer.

```viz
hnsw
```

**Real:** **15 ms → 1.6 ms**, same results as exact. The first try scored worse (recall@5 0.80): one helpdesk sentence was stored **891 times**, and hopping got stuck among identical points. Removing the copies fixed it: **0.93**.

**Build it:** steps 03–05

## IVFFlat: the other index

**Problem:** HNSW is slow to build. Is there a cheaper index?

> A library: go to the History section, then scan only those shelves.

**IVFFlat** sorts vectors into groups once. A search checks only the closest few groups.

```viz
hnsw ivf
```

**Real**, on Simform's chunks:

| Groups checked | Recall vs exact | p50 |
|---|---|---|
| 1 | 0.48 | 1.2 ms |
| 5 | 0.96 | 2.1 ms |
| 10 | 0.995 | 3.2 ms |

Quick to build, but must be rebuilt as data changes. Simform's files change daily, so we keep **HNSW**.

**Build it:** step 06

## When the filter empties the list

**Problem:** the index finds the nearest chunks **first**, then the company filter runs.

Initech has **5 of 2,898** chunks. All nearest candidates were Simform's, the filter removed them all: **0 results**.

```viz
filter-first
```

**Fix:** tell the index to keep hopping until enough rows pass the filter → **5 results**.

**Build it:** step 07

## Many users at once

**Problem:** Monday 9:00, everyone asks at once.

| At once | p50 | p95 |
|---|---|---|
| 1 | 85 ms | 107 ms |
| 4 | 198 ms | 245 ms |
| 16 | 641 ms | 700 ms |

Everyone waits for the same embedding model. The fix is more model servers, not a faster index.

**Build it:** step 08

## Smaller vectors

**Problem:** 2,560 numbers per chunk is 10 KB. A hundred million chunks is a terabyte.

```viz
vector-size
```

| Option | Size | recall@5 |
|---|---|---|
| Full | 10.2 KB | 0.95 |
| Half precision | 5.1 KB | 0.95 |
| First 1,024 numbers | 4.1 KB | 0.93 |
| Small model | 4.1 KB | 0.89, 5× faster |

Simform's 3,000 chunks are 30 MB: we keep full size. To change models later, fill a second column, compare on the answer key, then swap.

**Build it:** steps 09–10

## The whole picture

Play **Exact**, **HNSW**, **IVFFlat**, **Filter empties the list** and **Measure it**:

```viz
arch scale
```

**Measure it:** recall@5 **0.95**, same as exact, at a tenth of the time.

## Next problem

Support asks “How do I fix error E-4471?” 4 of the top 5 are other codes: E-4764, E-4871, E-4457, E-4741. Close in meaning, wrong code.
