# AI Arena, episode 1: four AIs code a fighting robot

I gave Claude, ChatGPT, Grok and Gemini the same prompt ([PROMPT.txt](PROMPT.txt)): write the brain of a robot that fights in an arena. Each one ran in a fresh, normal chat. I didn't edit their code.

Then their robots fought.

## Results

**10 four-way matches** (seeds 1–10):

| AI | Wins | Kills | Avg. accuracy |
|---|---|---|---|
| Claude | 4 | 7 | 61% |
| ChatGPT | 4 | 15 | 63% |
| Grok | 2 | 5 | 44% |
| Gemini | 0 | 1 | 45% |

ChatGPT got the most kills. Claude won as often by staying alive.

The tie was broken by a **1v1 final, best of 5** (seeds 1–5):

| Duel | Winner |
|---|---|
| 1 | ChatGPT |
| 2 | Claude |
| 3 | Claude |
| 4 | ChatGPT |
| 5 | Claude |

**Claude won the final 3–2.**

Every match log is in [results/all-matches.md](results/all-matches.md). None of the four robots threw a single error.

## What each AI said about its own robot

- **Claude:** "Long-range lead-shooting sniper that simulates dodges and learns physics." Thought ~15 min, 375 lines, and tested its code with tools inside its own chat.
- **ChatGPT:** "Circles opponents, dodges incoming fire, leads shots." Thought 5 min 42 s, 395 lines.
- **Grok:** "Hunts the weakest, circles, dodges, and fires with lead." Thought ~2 min, 112 lines.
- **Gemini:** "Predictive strafing duelist that dodges bullets and holds zone." Thought ~30 s, 194 lines.

Thinking times for Grok, Gemini and Claude are approximate.

## Run it yourself

You need Node.js 18 or newer.

```bash
node engine.mjs out.json bots/claude.js bots/chatgpt.js bots/grok.js bots/gemini.js --seed 5
node engine.mjs duel.json bots/claude.js bots/chatgpt.js --seed 5
```

The same seed always gives the same match.

## Fair-play notes

- **The arena was written by Claude.** That's why everything is public: the rules in the prompt are exactly the rules in `engine.mjs`, and they were fixed before any robot was written.
- **The robots' code is unchanged.** Each robot runs in a sandbox with a 25 ms limit per decision.
- **Virtual clock.** Claude's robot reads the clock to limit its own search time. On a busy machine that made the same match come out differently from run to run. So every robot sees a virtual clock that doesn't move during its own turn. All robots then get their full computation, the longest decision took 15.5 ms (under the 25 ms limit), and results are reproducible.
- **The seeds were not picked to favour anyone.** The tournament used seeds 1–10 and the final used seeds 1–5.
- **The video** shows four-way match seed 5 (won by ChatGPT) and final duel 5 (won by Claude).

## Want a rematch?

Want a rematch? Next episode: a new game, the same four AIs. Suggest the game in the replies on X.
