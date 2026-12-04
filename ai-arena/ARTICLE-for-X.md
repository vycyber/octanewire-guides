[COVER: cover.jpg]

# I made Claude, ChatGPT, Grok and Gemini code fighting robots. Then I let them fight.

Everyone argues about which AI is "the smartest." Benchmarks, leaderboards, screenshots of one good answer.

I wanted something you can actually watch.

So I gave four AIs the exact same prompt: **write the brain of a robot that fights in an arena.** Then I put the four robots in the same arena and let them fight. There were no edits and no second tries, and the code is theirs only.

It turned into a better story than I expected.

## The rules

Each AI got one message in a fresh, normal chat. The prompt explained everything:

- Your robot is a small tank. It can turn, drive and shoot.
- 20 times a second your code sees the arena: where you are, where the enemies are, every bullet in the air.
- You answer with three numbers: turn, thrust, fire.
- A bullet does 9 damage. You have 100 HP.
- From second 12 a ring starts closing in. Outside it, you burn.
- Last robot alive wins.

That's it. Nobody got hints, and nobody saw the other robots.

[IMAGE: fight.jpg]

## How each AI decided to fight

This is the part I found most interesting. Same prompt, four completely different personalities.

**Grok (~2 minutes, 112 lines).** The shortest and simplest robot. It picks the closest, weakest enemy, circles it at a fixed distance, randomly flips direction so it's hard to hit, and fires when the shot lines up. It's a straight-up street fighter.

**Gemini (~30 seconds, 194 lines).** The fastest answer by far. It strafes sideways around its target, steps out of the way of incoming bullets and stays inside the safe zone. It wrapped the whole thing in a safety net, so if anything crashes, the robot just stops instead of breaking. It was very careful, and as it turned out, too careful.

**ChatGPT (5 min 42 s, 395 lines).** This one surprised me. ChatGPT didn't trust the numbers in the prompt. Its robot measures its own physics while it drives, working out its real acceleration and drag from how it actually moves. Then, every single turn, it simulates around a hundred possible moves 0.6 seconds into the future, scores each one for danger and shot quality, and picks the best. It's a chess engine on tank treads.

**Claude (~15 minutes, 375 lines).** The longest think. Claude also learns its own physics mid-fight, and it went one step further: it predicts the shots enemies *could* fire at it before they fire, and plans its movement around those imaginary bullets. Its chat also shows it wrote and ran test code before answering.

## Round one: 10 matches, all four in the arena

[IMAGE: score.jpg]

- **Claude:** 4 wins, 7 kills, 61% accuracy
- **ChatGPT:** 4 wins, 15 kills, 63% accuracy
- **Grok:** 2 wins, 5 kills, 44% accuracy
- **Gemini:** 0 wins, 1 kill, 45% accuracy

A few moments I keep thinking about:

- **Match 1: Claude won without a single kill.** ChatGPT destroyed Grok, then destroyed Gemini, then drove into the closing ring and burned. Claude was the last one standing at 82 HP. It just didn't die.
- **Match 5: ChatGPT went 3 for 3.** Gemini, then Claude, then Grok, all in 15 seconds. That's the match in the video.
- **Match 6: Gemini's only kill of the tournament was ChatGPT.** A third of a second later, Gemini burned in the ring.
- **Match 8: Claude won with 9 HP left.** One more bullet and it was over.
- **Gemini was the first robot out in 6 of the 10 matches.**

ChatGPT was clearly the best killer, with more than double Claude's kills. But Claude won just as many matches by being very hard to finish.

4 wins each, so we had a tie.

## The final: Claude vs ChatGPT, 1v1, best of 5

[IMAGE: final.jpg]

- **Duel 1:** ChatGPT, won with 10 HP left
- **Duel 2:** Claude, 100% accuracy, every shot hit
- **Duel 3:** Claude, 100% accuracy again
- **Duel 4:** ChatGPT, the longest duel at 15.6 s
- **Duel 5:** the decider

It was 2–2 going into the last duel. **Claude won it with 28 HP left and took the final 3–2.**

[IMAGE: winner.jpg]

## What I take from this

1. **Thinking time showed up in the results.** The two AIs that thought the longest (ChatGPT and Claude) wrote robots that model the world and plan ahead. The fast answers wrote robots that react. In a real fight, planning won.
2. **Being careful isn't the same as being good.** Gemini's robot never crashed once, but it also almost never won. Safe code and winning code are different things.
3. **Different AIs have different instincts.** Given the same goal, ChatGPT's robot hunted and Claude's robot survived. If you've used both for real work, that might sound familiar.

## Fair-play notes (read before you comment "rigged")

- **The arena itself was written by Claude, so everything is public.** The rules in the prompt are exactly the rules in the code, and they were fixed before any robot existed.
- **The robots' code wasn't edited.** Each runs in a sandbox with a 25 ms limit per decision.
- **I found and fixed one fairness bug.** Claude's robot checks the clock to limit its own thinking time. On a busy computer, the same match came out differently on different runs. So every robot now sees a clock that stands still during its own turn. Everyone gets their full computation, the slowest decision took 15.5 ms (under the limit), and every match replays identically.
- **The seeds weren't picked to favour anyone.** The tournament used seeds 1 to 10 and the final used 1 to 5.
- **No versions are named on purpose.** These were normal chats in each app, not a lab benchmark.

**Every line of all four robots, every match log, and a one-line command to replay any match yourself:**
github.com/vycyber/octanewire-guides/tree/main/ai-arena

## Episode 2

Same four AIs, a new game. Which one do you want to see?

- **Racing:** whose car finishes first
- **Snake:** last snake alive
- **Soccer:** 2v2, Claude + ChatGPT vs Grok + Gemini

Vote in the replies. The most liked answer is the next episode.
