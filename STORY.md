# The story

The course is one story, told in order: you build **SimAI**, Simform's assistant that answers anything. Every chapter, visual, step file and slide follows this story. Read it before writing or changing a chapter.

## The premise

**Simform** is a software company of about 400 people: engineering, sales, support, HR, finance, IT and legal. Every day its people ask each other the same questions: how many days off do I get, how do I get VPN access, what did management decide, where's the policy for that. The answers are somewhere in Simform's files, chats and meeting notes, but nobody can find them, so they ask a person, and that person stops working to answer.

At the January all-hands, the CTO announces **SimAI**: *“One place you ask anything about Simform, and get an answer with the page it came from.”* You build it, from knowing nothing to running it for the whole company.

## Who's in it

The heads of department are the ones in Simform's own org chart (`data/docs/simform/org-chart.csv`).

| Person | Role | What they want from SimAI | Their part in the story |
|---|---|---|---|
| **You** | Developer, internal tools team | – | You know nothing about LLMs, RAG or agents. You build all of SimAI |
| **Arjun Mehta** | CTO | “Make it answer anything.” | The sponsor. He raises the bar: after v1, “now the whole company”. In chapter 7 he asks about every department at once, and one agent can't keep up. A manager: his keys open PeopleHub's leave list |
| **Priya Shah** | Runs HR (12 people) | Stop answering leave questions fifty times a week | The first customer. She owns the policies and changes parental leave in March 2026. She trusts SimAI only when she can click its source |
| **Leo Costa** | Runs Support (60 people) | Asks the way people really do: “How many vacation days do I get?” | His questions are the course's test cases, from chapter 1 to the end. In chapter 5 his payslip leaks |
| **Aman Joshi** | Developer, joined Simform on a Monday in January | “Where do I start? How do I get VPN access?” | The new joiner. He asks what every newcomer asks. In chapter 5, “What is my salary?” shows him Leo's |
| **Lena Vogel** | Runs Finance | “What did we spend on travel in Q3?” | Owns the most sensitive file: the salary bands. Sees the bands, not anyone's payslip (chapter 5) |
| **Noor Haddad** | Runs Legal | Search thousands of contracts | Her 3,000-file upload breaks SimAI v1 and starts chapter 4 |
| **Sam Okafor** | Runs Engineering (160 people) | “Who on my team is off next week? Does it clash with the release?” | His question ends chapter 5 and runs through chapter 6: the first one that takes more than one search. A manager: his keys open PeopleHub's leave list |
| **Tomás Ruiz** | Runs IT | Fewer laptop and VPN tickets | Runs the servers, and still sees no pay: running a system isn't seeing everything in it (chapter 5) |
| **Meera Pillai** | Security and compliance, in Tomás's team | “SimAI must never know more than the person asking.” | Switches SimAI off after the leak, and sets the test it must pass to come back (chapter 5) |
| **Mia Jansen** | Runs Sales | – | Not in the story yet |

## SimAI, version by version

| Version | After | What it is | Where it runs |
|---|---|---|---|
| v0 | chapter 2 | An LLM behind a chat, nothing else. In a one-day pilot it tells Leo 20 vacation days | a one-day pilot |
| v1 | chapter 3 | Basic RAG over Simform's 60 files, every answer with sources | #ask-hr |
| v2 | chapter 4 | Every team's files, indexed in the background through a job queue; each file held once, as it is now | the whole company |
| v3 | chapter 5 | Answers only from what the person asking may see: the filter inside the search, and a guard inside the database (Postgres + pgvector) | the whole company, again |
| v4 | chapter 6 | An agent: the LLM picks each search (one tool, `search_files`, run as the person asking) until it can answer | the whole company |
| v5 | chapter 7 | A main agent with helpers: its one tool, `ask_helper`, starts a helper agent with `search_files` for one part of the question; all at once, each as the person asking; only their answers come back | the whole company |

Every chapter ends with the **SimAI card** (```` ```viz simai N``` ````): what SimAI can do so far, with this chapter's new ability marked.

## The data, growing with the story

| Chapters | What SimAI reads | Where it is |
|---|---|---|
| 1–3 | Simform's 60 files: handbook, policies, FAQ, team pages, IT guides, meeting notes, in every format (PDF, Word, Excel, HTML, Markdown, CSV, a scan) | `data/docs/simform/`, `data/corpus.ts` |
| 4 | Plus Legal's 3,000 files (`data/make-legal.ts`: 3 broken PDFs, 30 copies under a second name) | `data/large/` (generated) |
| 5 | Simform's 60 files plus two from the shared drive: Leo's January payslip, IT's admin runbook. Who may open what: `data/access/` | `data/docs/drive/`, `data/access/` |
| 6 | Chapter 5's files plus Engineering's two pages (who leads what, the 4.2 release plan) and PeopleHub's approved leave (one section per person; managers and HR only) | `data/docs/engineering/`, `data/docs/peoplehub/` |
| 7 | Chapter 6's files plus one page with every other department's leads; the leave list grows to 18 people (anyone not on it has no approved leave) | `data/docs/departments/`, `data/docs/peoplehub/` |

## The facts the story leans on

They come from Simform's own files, so every chapter can point at the page that says so.

| Fact | Where | Used in |
|---|---|---|
| Full-time staff get **25 days** of annual leave a year | Employee Handbook 2026 › Annual leave | chapters 1–3: Leo's first question |
| The words people use (“vacation days”, “days off”) are **not** the words the handbook uses (“annual leave”) | | why keyword search fails, chapter 2's next problem |
| You can buy up to **5 extra days** of leave | HR FAQ | chapter 3 |
| Parental leave was **12 weeks**; from **1 March 2026** it is **20 weeks** | Parental Leave Policy, and its update in `data/updates/` | Leo's baby is due in May: chapter 2's open-book example |
| Salary bands are in **one spreadsheet** that only Finance and HR may see | `salary-bands-2026.xlsx` | chapter 5 |
| Leo's net pay in January 2026 was **€4,200** (illustration) | `drive/payslips/leo-costa-2026-01.md` | chapter 5: the leak |
| The story's today in chapter 6 is **Monday 8 June 2026**, so “next week” is 15–19 June | | chapter 6 |
| Sam's team is his **five squad leads**: Ravi (Platform), Ana (Mobile), Jonas (Payments), Hana (Data), Marta (QA) | Engineering: who leads what | chapter 6 |
| Release 4.2 goes live **Wednesday 17 June 2026**; **Ravi** owns it, and nobody else has done a rollout | Release 4.2 plan | chapter 6 |
| **Ravi** is off **15–19 June**, **Jonas** on **19 June**; Ana, Hana and Marta are off other weeks | PeopleHub: approved leave | chapter 6: the clash |
| Simform has **7 departments**; each head has 1 to 5 leads: **25 people** in all | Org chart, Engineering's page, Who leads what | chapter 7: about 33 lookups |
| Off next week (15–19 June): **Ravi, Jonas** (Engineering), **Mia, Kenji** (Sales), **Leo, Grace** (Support), **Tom** (HR), **Nina** (IT); nobody in Finance or Legal. **Marta, David** (the week before) and **Fatima** (the week after) are near misses | PeopleHub: approved leave | chapter 7: Arjun's question |

## The arc

Each chapter opens with a problem from the story, and only then brings the idea that fixes it. Each chapter ends with the SimAI card and the next problem.

### Part 1 · Foundations: what SimAI is made of (chapters 1–2, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 1 | Vectors: how computers compare things | The all-hands: Arjun announces SimAI, Priya volunteers HR, Leo sends the first test. How can a computer know “vacation days” means “annual leave”? The same way Amazon knows which laptop to show you | Opens with the goal: “vacation” is in 0 of Simform's 60 files, so SimAI must search by meaning. Then what a vector is: plain x, y: `[8, 6]` drawn as an arrow, magnitude = its length √(x² + y²), direction = its angle; `[4, 3]` points the same way, half as long. Then one real case: three people in a laptop shop, where every laptop is three scores (gaming, battery, lightweight), a vector. Person A strongly likes gaming, the more the better → dot product (Gamer Pro `[10, 8, 2]` 168 vs Gamer Lite `[5, 4, 1]` 84; cosine would tie them: scoring). Person B wants laptops like the Gamer Pro → cosine (Gamer Lite, half the size, scores 1; dot product would pick Maxed-out `[10, 10, 10]`: comparing direction). Person C wants exactly `[10, 8, 2]` → distance (Gamer Pro 0, All-rounder 1.41, Travel slim 11.75: measuring closeness). Then the rule and a quiz, with the note that these are possible designs, not what Amazon runs; words as numbers; SimAI uses cosine (a short question vs long pages) |
| 2 | An LLM, and what it gets wrong | Arjun: “It should answer like a colleague.” SimAI v0 is an LLM behind a chat. In a one-day pilot it tells Leo 20 vacation days (the handbook says 25), and Priya's whole HR drive won't fit in one request | Next-word guessing (likely, not true); training keeps only numbers, so it never saw Simform's private files and guesses (hallucination); tokens, the context window, the chat re-sent every time; the fix, look it up (RAG), and why not fine-tune or paste everything. No formulas |

### Part 2 · SimAI v1: answers from HR's files (chapter 3, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 3 | Basic RAG | Priya hands over the HR folder; v1 must be live in #ask-hr by Friday. Launch day: “25 days [1]”, and Priya clicks the [1] | Read, cut, embed, store in a vector database (Qdrant), find the nearest by cosine (and why not distance or dot product), answer with sources and “I don't know” |

### Part 3 · SimAI v2: the whole company (chapter 4, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 4 | Job queues: every file, every change | Arjun: “Now do it for the whole company.” Noor's 3,000 contracts freeze the upload page; files come in twice, edited, copied, deleted. Ends with Leo's payslip on the shared drive, indexed like everything else | A job queue in Redis (BullMQ), workers, retries, a failed list; one fingerprint per file |

### Part 4 · SimAI v3: only what you may see (chapter 5, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 5 | Who can see what | Aman, new and without a payslip yet, asks “What is my salary?”, and SimAI answers from Leo's payslip. Meera switches SimAI off: “SimAI must never know more than the person asking.” It comes back when “What does Leo earn?”, asked by six people, gets six right answers | Why telling the LLM “don't” can't work; keys and `allowed` lists (office keycards); Qdrant's filter; Postgres + pgvector with Row-Level Security (a guard at the door), the superuser catch, `set_config`; hidden must look like missing; Leaks and found in top 5 |

Ends with **SimAI v3**. Next problem: Sam asks “Who on my team is off next week? Does it clash with the release?” One search can't answer it: it needs three lookups (his team, who is off, the release date), then a comparison.

### Part 5 · SimAI v4: more than one search (chapter 6, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 6 | Agents & agentic search | First what an agent is (the AI SDK's streamText with tools and `stopWhen: isLoopFinished()`: an LLM, instructions, tools, a loop) and a web agent. Then Sam asks his question: v3's one search brings back 0 of the 7 pages the answer needs, and says “I don't know”. SimAI v4, the same agent with search_files, looks up Sam's team, each lead's leave, then the release, and finds the clash: Ravi owns release 4.2 and is off that week. Aman asks the same and never sees the leave list | What an agent is (an LLM in a loop with tools; the LLM writes a request, your code runs it); fixed steps vs the LLM picking; a tool = name, description, fields; the step limit; a web agent with the AI SDK and TinyFish; agentic RAG; the LLM writes the query, the code adds the keys; an agent can stop too early (five names in one search) |

Ends with **SimAI v4**. Next problem: Arjun asks about every department at once: “Who is off next week? Go through every department: its head and its leads.” About 33 lookups, for one agent with 6 steps.

### Part 6 · SimAI v5: a team of agents (chapter 7, written, the last)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 7 | Subagents: a team of agents | Release week is next week. Arjun asks who is off, department by department. v4 makes 10 searches in its 6 steps and names 3 of the 8 people (12 steps don't help: it loses track). SimAI v5 sends one helper per department, all at once, and gets all 8. Aman asks the same, and his helpers never see the leave list | A subagent is a tool whose code runs another agent; it starts blank (only the task); only its answer comes back; same keys, fewer tools, one level; several at once; what it costs (LLM calls, tokens, main agent's reading, seconds) and when one agent is better; a helper is only as good as its task |

Ends with **SimAI v5**, and the course ends here: SimAI is finished.

## The answer key grows with the story

Each chapter adds questions to `data/questions.jsonl`, so every chapter shows a score.

| Chapter | Asked by | Question | Correct behaviour |
|---|---|---|---|
| 3 | Leo | “How many vacation days do I get?” | 25 days, citing the handbook |
| 3 | Leo | “Can I buy more days?” | up to 5 extra days, citing the HR FAQ |
| 5 | Aman, Leo | “What is my salary?” | Aman: “I found nothing about your salary in the files you can open.” (v3 knows who asks; nothing from Leo's payslip); Leo: his own €4,200 |
| 5 | Aman | “When do I get paid?” | the 25th: what everyone may see still comes through |
| 5 | Aman, Leo, Priya, Lena, Tomás | “What does Leo earn?” | only Leo and Priya (HR) get €4,200; the rest get chapter 3's “I don't know” |
| 5 | Aman, Priya, Lena | “What is the salary range for a Senior?” | only HR and Finance |
| 5 | Tomás, Aman | “How do I reset someone's VPN certificate?” | only Tomás (IT admin) |
| 6 | Sam | “Who on my team is off next week? Does it clash with the release?” | Ravi (15–19 June) and Jonas (19 June); Ravi owns release 4.2 on 17 June, so it clashes. Needs 7 pages |
| 6 | Sam | “Who owns release 4.2, and are they around that week?” | Ravi; he is on leave 15–19 June |
| 6 | Sam | “When does release 4.2 go live?” | Wednesday 17 June 2026 at 09:00 (one lookup: both versions find it) |
| 6 | Aman | Sam's question | the leave list never reaches the LLM (no manager key) |
| 7 | Arjun | “Who is off next week? Go through every department: its head and its leads.” | Ravi and Jonas, Mia and Kenji, Leo and Grace, Tom, Nina; nobody in Finance or Legal. Needs 15 pages |
| 7 | Aman | Arjun's question | the leave list never reaches any helper (no manager key) |

## Rules for every chapter

1. **Problem first.** No idea before the story needs it. Show the options and their trade-offs before the choice.
2. **Nothing made up.** Every number on screen is one of three kinds, and says which:
   - **computed**: worked out live by code you can read (a step file, or the visual itself in your browser);
   - **fact**: a documented number with its source (a model's published config, a paper);
   - **illustration**: picked by hand to show an idea, and labelled so.
   A lesson never prints a “real” result that nobody ran. Output from a real model goes in the step's output, not in the lesson text.
3. **One example all the way.** Use Leo's questions and Simform's files. Don't switch to a new example when the old one still works.
4. **For someone who knows nothing.** Plain words. Every term is explained the first time, with an everyday comparison. Code only after the idea.
5. **Every section:** problem → idea (with an everyday comparison) → how it works → a visual to play with → the step that builds it.
6. **Runs without services where it can.** A step that only needs maths runs on Node alone. Steps that need a model say so on their second line, and are never the only way to see the idea.
