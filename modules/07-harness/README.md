# Harness engineering

> Anyone can use the same model you do. What you write around it, the harness, decides most of how good your agent is.

## Agent = model + harness

A new hire who's very smart still does the job only as well as their onboarding, their tools and their checklist allow. The model is the smart hire. **The harness is everything else**, and you already built one in chapter 6:

| Part of the harness | In SimAI (chapter 6) |
|---|---|
| What it's told | SimAI's rules first; today's date and who is asking last |
| What it can use | one tool, `search_files`: a name, one line saying what it does, one field to fill in |
| What it may see | the keys come from the login, never from the LLM (chapter 5's rule) |
| How long it runs | up to 6 steps; on the last one it gets no tools, so it must answer |
| What comes back | every page numbered, like [3], so the answer can point at it |

- LangChain kept the same model and changed only its harness. Its agent's score on Terminal Bench 2.0 went from 52.8 to 66.5 ([LangChain, February 2026](https://blog.langchain.com/improving-deep-agents-with-harness-engineering)).

## Harness engineering: never the same mistake twice

```flow
Run it | Read what it did | *Change the harness | Ask again
```

- When the agent gets something wrong, don't just fix that one answer. **Change the harness so that mistake can't come back** ([Mitchell Hashimoto](https://mitchellh.com/writing/my-ai-adoption-journey)).
- You already did it once. In chapter 6 the agent put all five names in one search, missed Jonas, and told Sam there was no clash. One line in its instructions, *one person per search*, fixed it for every question after.
- What you can change: **what it's told** (instructions, a short map of what exists), **what it can use** (its tools, and what they send back), **how it runs** (how many steps, checking its own work before it answers) and **how you know** (each run written down, the answer key asked again after every change).
- It isn't a filter on what comes out. A harness makes the same model **do the job right** more often.
