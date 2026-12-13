# Where it falls short, and the fix

> SimAI v0's pilot finds four bugs. One idea fixes them: look up the page first.

**SimAI v0** = an LLM behind Simform's chat, nothing else. Leo and Aman used it for a day.

**What went wrong, and why?** Priya's pilot report has four bugs.

## Bug 1: it forgets

> **Pilot report:** Leo said who he was. One message later, SimAI didn't know.

```viz
stateless
```

- **Why:** each message is a separate **request**. The model keeps **nothing** in between (**stateless**).
- **Fix:** the app sends the **whole chat** every time.

## Bug 2: it can only read so much

> **Pilot report:** Priya: “Just give it the whole HR drive.” It doesn't fit.

```viz
window
```

- **Why:** the **context window** is the most tokens it reads at once. Past it, text is cut.
- **So:** we can't send everything. We must send **only the right pages**.

## Bug 3: it answers from memory, and makes things up

> **Pilot report:** Leo asked how many vacation days he gets. SimAI said **20**. The handbook says **25**.

```viz
not-a-search
```

- **Why:** after training, only the **weights** are left. There is no text to look up.
- So it can't say **where** an answer came from.
- Doesn't know → answers anyway, sounding sure. That's a **hallucination**, and that's the “20”.

## Bug 4: it never read Simform's files

> **Pilot report:** Parental leave: wrong. Aman's VPN steps: for a VPN Simform doesn't use.

```viz
cutoff
```

- **Why:** it learned from **public** text, up to a **date**.
- Simform's files are **private** and newer. It never saw them.

## Three ways to fix it

**Bugs 2, 3 and 4 have one cause: Simform's facts aren't in front of the model. How do we put them there?**

```viz
needs
```

- **Fine-tune:** train it more. Good for style, bad for facts that change.
- **Paste everything:** too big (bug 2), too expensive.
- **Look it up:** send only the right page. ✓

## RAG: look it up, then answer

**How does “look it up” work?**

> **Everyday example:** an open-book exam.

```viz
open-book
```

- **R**etrieve the page → **A**ugment the prompt → **G**enerate the answer.
- Fixes bugs **3** and **4** (answers from Simform's page, with a source **[1]**) and **2** (only that page is sent).
- Bug **1** is fixed by sending the chat along.

## SimAI so far, and the next problem

```viz
simai 3
```

Priya hands over HR's **60 files**: “Live in #ask-hr by Friday.” RAG's first step is **find the right page**, and Leo types “vacation days” while the handbook says “annual leave”. Matching letters won't find it.
