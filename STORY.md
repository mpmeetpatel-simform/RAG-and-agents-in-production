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
| **Arjun Mehta** | CTO | “Make it answer anything.” | The sponsor. He raises the bar: after v1, “now the whole company” |
| **Priya Shah** | Runs HR (12 people) | Stop answering leave questions fifty times a week | The first customer. She owns the policies and changes parental leave in March 2026. She trusts SimAI only when she can click its source |
| **Leo Costa** | Runs Support (60 people) | Asks the way people really do: “How many vacation days do I get?” | His questions are the course's test cases, from chapter 1 to the end. In chapter 6 his payslip leaks |
| **Aman Joshi** | Developer, joined Simform on a Monday in January | “Where do I start? How do I get VPN access?” | The new joiner. He asks what every newcomer asks. In chapter 6, “What is my salary?” shows him Leo's |
| **Lena Vogel** | Runs Finance | “What did we spend on travel in Q3?” | Owns the most sensitive file: the salary bands. Sees the bands, not anyone's payslip (chapter 6) |
| **Noor Haddad** | Runs Legal | Search thousands of contracts | Her 3,000-file upload breaks SimAI v1 and starts chapter 5 |
| **Sam Okafor** | Runs Engineering (160 people) | “Who on my team is off next week? Does it clash with the release?” | His question ends chapter 6: the first one that takes more than one search |
| **Tomás Ruiz** | Runs IT | Fewer laptop and VPN tickets | Runs the servers, and still sees no pay: running a system isn't seeing everything in it (chapter 6) |
| **Meera Pillai** | Security and compliance, in Tomás's team | “SimAI must never know more than the person asking.” | Switches SimAI off after the leak, and sets the test it must pass to come back (chapter 6) |
| **Mia Jansen** | Runs Sales | – | Not in the story yet |

## SimAI, version by version

| Version | After | What it is | Where it runs |
|---|---|---|---|
| v0 | chapter 3 | An LLM behind a chat, nothing else. The pilot goes wrong four ways | a one-day pilot |
| v1 | chapter 4 | Basic RAG over Simform's 60 files, every answer with sources | #ask-hr |
| v2 | chapter 5 | Every team's files, indexed in the background through a job queue; each file held once, as it is now | the whole company |
| v3 | chapter 6 | Answers only from what the person asking may see: the filter inside the search, and a guard inside the database (Postgres + pgvector) | the whole company, again |

Every chapter ends with the **SimAI card** (```` ```viz simai N``` ````): what SimAI can do so far, with this chapter's new ability marked.

## The data, growing with the story

| Chapters | What SimAI reads | Where it is |
|---|---|---|
| 1–4 | Simform's 60 files: handbook, policies, FAQ, team pages, IT guides, meeting notes, in every format (PDF, Word, Excel, HTML, Markdown, CSV, a scan) | `data/docs/simform/`, `data/corpus.ts` |
| 5 | Plus Legal's 3,000 files (`data/make-legal.ts`: 3 broken PDFs, 30 copies under a second name) | `data/large/` (generated) |
| 6 | Simform's 60 files plus two from the shared drive: Leo's January payslip, IT's admin runbook. Who may open what: `data/access/` | `data/docs/drive/`, `data/access/` |

## The facts the story leans on

They come from Simform's own files, so every chapter can point at the page that says so.

| Fact | Where | Used in |
|---|---|---|
| Full-time staff get **25 days** of annual leave a year | Employee Handbook 2026 › Annual leave | chapters 1–4: Leo's first question |
| The words people use (“vacation days”, “days off”) are **not** the words the handbook uses (“annual leave”) | | why keyword search fails, chapter 3's next problem |
| You can buy up to **5 extra days** of leave | HR FAQ | chapter 4 |
| Parental leave was **12 weeks**; from **1 March 2026** it is **20 weeks** | Parental Leave Policy, and its update in `data/updates/` | Leo's baby is due in May: chapter 3's bug 4 |
| The summer party moved to **26 June**, **€25** per person | Management meeting notes, 2026-01-12 | not used yet |
| Salary bands are in **one spreadsheet** that only Finance and HR may see | `salary-bands-2026.xlsx` | chapter 6 |
| Leo's net pay in January 2026 was **€4,200** (illustration) | `drive/payslips/leo-costa-2026-01.md` | chapter 6: the leak |
| Day 1: pick up your laptop at the IT desk on the **2nd floor** | Onboarding Checklist | not used yet |

## The arc

Each chapter opens with a problem from the story, and only then brings the idea that fixes it. Each chapter ends with the SimAI card and the next problem.

### Part 1 · Foundations: what SimAI is made of (chapters 1–3, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 1 | Vectors: how computers compare things | The all-hands: Arjun announces SimAI, Priya volunteers HR, Leo sends the first test. How can a computer know “vacation days” means “annual leave”? The same way Amazon knows which laptop to show you | Taught through one real case: three people in a laptop shop, where every laptop is three scores (gaming, battery, lightweight), a vector. Person A strongly likes gaming, the more the better → dot product (Gamer Pro `[10, 8, 2]` 168 vs Gamer Lite `[5, 4, 1]` 84; cosine would tie them: scoring). Person B wants laptops like the Gamer Pro → cosine (Gamer Lite, half the size, scores 1; dot product would pick Maxed-out `[10, 10, 10]`: comparing direction). Person C wants exactly `[10, 8, 2]` → distance (Gamer Pro 0, All-rounder 1.41, Travel slim 11.75: measuring closeness). Then the rule and a quiz, with the note that these are possible designs, not what Amazon runs; words as numbers; SimAI uses cosine (a short question vs long pages) |
| 2 | How an LLM works | Arjun: “It should answer like a colleague.” SimAI needs a voice. You play SimAI and write Leo's reply one word at a time, then open the LLM up | Next-word guessing and chances, tokens and IDs, attention (words look at each other), training and weights. No formulas |
| 3 | Where it falls short, and the fix | SimAI v0's one-day pilot. Priya's pilot report lists four bugs: it forgets Leo, the HR drive doesn't fit, it says “20 days”, it never saw Simform's parental leave or VPN. Arjun's whiteboard: three fixes | Stateless, the context window, weights not a search, hallucination, frozen and private knowledge; fine-tune vs paste everything vs RAG |

### Part 2 · SimAI v1: answers from HR's files (chapter 4, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 4 | Basic RAG | Priya hands over the HR folder; v1 must be live in #ask-hr by Friday. Launch day: “25 days [1]”, and Priya clicks the [1] | Read, cut, embed, store in a vector database (Qdrant), find the nearest by cosine (and why not distance or dot product), answer with sources and “I don't know” |

### Part 3 · SimAI v2: the whole company (chapter 5, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 5 | Job queues: every file, every change | Arjun: “Now do it for the whole company.” Noor's 3,000 contracts freeze the upload page; files come in twice, edited, copied, deleted. Ends with Leo's payslip on the shared drive, indexed like everything else | A job queue in Redis (BullMQ), workers, retries, a failed list; one fingerprint per file |

### Part 4 · SimAI v3: only what you may see (chapter 6, written)

| # | Chapter | What happens in the story | What you learn |
|---|---|---|---|
| 6 | Who can see what | Aman, new and without a payslip yet, asks “What is my salary?”, and SimAI answers from Leo's payslip. Meera switches SimAI off: “SimAI must never know more than the person asking.” It comes back when “What does Leo earn?”, asked by six people, gets six right answers | Why telling the LLM “don't” can't work; keys and `allowed` lists (office keycards); filter after vs inside the search (the librarian); Qdrant's filter; Postgres + pgvector with Row-Level Security (a guard at the door), the superuser catch, `set_config`; hidden must look like missing; Leaks and found in top 5 |

Ends with **SimAI v3**. Next problem: Sam asks “Who on my team is off next week? Does it clash with the release?” One search can't answer it: it needs three lookups (his team, who is off, the release date), then a comparison.

### What comes next

Decided one chapter at a time. Nothing after chapter 6 is planned here until it is agreed.

Agreed so far: chapter 7 is **agentic RAG**, starting from Sam's question. Every tool the agent uses runs as the person asking (chapter 6's rule). Answers come only from Simform's files, never from the model's own knowledge. Search quality (hybrid, reranking) comes after, when the agent's searches show an exact term being missed.

## The answer key grows with the story

Each chapter adds questions to `data/questions.jsonl`, so every chapter shows a score.

| Chapter | Asked by | Question | Correct behaviour |
|---|---|---|---|
| 4 | Leo | “How many vacation days do I get?” | 25 days, citing the handbook |
| 4 | Leo | “Can I buy more days?” | up to 5 extra days, citing the HR FAQ |
| 6 | Aman, Leo | “What is my salary?” | Aman: “I found nothing about your salary in the files you can open.” (v3 knows who asks; nothing from Leo's payslip); Leo: his own €4,200 |
| 6 | Aman | “When do I get paid?” | the 25th: what everyone may see still comes through |
| 6 | Aman, Leo, Priya, Lena, Tomás | “What does Leo earn?” | only Leo and Priya (HR) get €4,200; the rest get chapter 4's “I don't know” |
| 6 | Aman, Priya, Lena | “What is the salary range for a Senior?” | only HR and Finance |
| 6 | Tomás, Aman | “How do I reset someone's VPN certificate?” | only Tomás (IT admin) |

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
