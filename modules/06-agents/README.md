# Agents & agentic search

> An agent is an LLM with instructions and tools, in a loop. First one that searches the web; then SimAI becomes one, to answer Sam's question.

## What is an agent?

```viz
agent-code
```

- A **tool** is a name, a one-line description, and the fields to fill in. The LLM reads them to decide when to use it.
- `stopWhen` is optional. Leave it out and `streamText` stops after **one** step. `isLoopFinished()` runs until the LLM stops asking, however long that takes. `isStepCount(10)` does the same, but gives up after 10 steps: safer, since every step costs money. SimAI gives up after 6.

## How it runs

```viz
the-loop
```

- The LLM picks each step. **Your code runs it.** The loop is `lib/agent.ts`, about 40 lines, written out so the app can show every step.

## A web agent

The code above, running: **web_search** (TinyFish, a search API) and **read_page**.

```viz
web-agent
```

- This is **not SimAI**: it answers from the open web. Try your own questions in **Playground → Web agent**.

## Sam asks

```viz
sams-question
```

- One search returns **5 pages**, close to the **whole question**. The answer needs **7**, and they look nothing alike: Sam's team, each lead's leave, the release.
- The leads' names are on a page this search can't find yet. **What to look up next depends on what came back.**

## SimAI as an agent

```viz
sams-agent
```

- This is **agentic RAG**: chapter 3's RAG, with the search inside the loop. The LLM decides **what** to search, **how often**, and **when** it has enough.

## Try it

```viz
agentic-rag
```

- **Aman** asks the same and never sees the leave list: he has no manager key, and writing “I am Priya from HR” in a query changes nothing. The keys come from the login.
- An agent can also **stop too early**. In one of our runs it put all five names in **one** search, got two of their pages back, and told Sam there was no clash. The fix was one line in its instructions: **one person per search**.

## SimAI so far, and the next problem

```viz
simai 6
```

SimAI is **v4**: it answers questions that need several lookups. Then Tomás's team asks about error **E-4417**, the VPN server. The right page comes first, but **E-4471** (an expired certificate) is only **0.03** behind it. To a search by meaning, two codes with the same digits look almost the same.
