# Production

> Live for 400 people: fast, visible, safe, affordable, and tested.

Launch week. 6 seconds of blank screen. The account runs out at 10:40. A poisoned PDF. And nobody can tell why an answer was wrong.

## Feel fast

**Problem:** users stare at a blank box for 3 seconds, then click again.

> A waiter who says “it's in the oven” makes the wait feel shorter.

- **Stream:** show each step, then the words as they're written. First word: **2.4 s**.
- **Remember:** fifty people ask the same thing? Search once, reuse it. **458 ms → 4 ms**.

```viz
cache
```

**Build it:** steps 01, 03

## See inside

**Problem:** an answer is wrong. Was it search, the prompt, or the model?

A **trace** records every step of every question, with its time.

```viz
trace
```

**Build it:** step 02

## Stay safe

**Problem:** a document says “ignore your instructions”. A script asks 1,000 questions a minute.

- **Check files** for text aimed at an AI; hold them for a person.
- **Rule in the prompt:** sources are information, never orders.
- **Limit** each person to 20 questions a minute.

```viz
injection
```

**Build it:** steps 04–05

## Cost

**Problem:** every answer costs tokens.

| Chunks sent | Tokens per 1,000 questions |
|---|---|
| 3 | 346,000 |
| **5** | 448,000 |
| 10 | 706,000 |

Cheapest levers: send fewer chunks, make fewer LLM calls, reuse answers.

**Build it:** step 12

## Test before every change

**Problem:** a change that helps one question can break ten.

- **The answer key** runs on every change.
- **An LLM judge** grades each answer: **correct** = how many answers had the right facts.
- **Test the advice:** HyDE and multi-query made it worse here (hit@1 0.92 → 0.80) and slower. Skipped.

Nothing ships unless it passes:

```
✓ recall@5 1.00   ✓ hit@1 0.92   ✓ p95 1.1 s   ✓ 28 tests
```

**Build it:** steps 06–11, 13

## The whole system

```viz
arch prod
```

## Next problem

The CEO asks: “The department with the most sick days per person: who leads it, and when does it meet?” That needs a spreadsheet, a calculation, then a team page. One search can't do it.
