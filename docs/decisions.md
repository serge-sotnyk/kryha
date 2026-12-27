# Decisions

Short notes on choices that are not obvious from the code.

## Physics

- The numbers and the order of operations come from the owner's test bench; the control throws are in
  `src/core/physics.test.ts`. A throw advances in ticks of 1/60 s (four steps of 1/240 s), and the brush changes only
  between ticks, so a throw is fully described by the aim, the length, the spin, a seed and a list of brush changes. A
  person's throw, a bot's throw, a replay and a saved match all go through the same `Slide`.
- The bench eased the brush once a frame, so its strength depended a little on the frame rate. Here it is eased once a
  tick with the same time constants.
- Between two ticks the picture moves the stones on along their speed. Without that a stone would jitter, because 1.7
  ticks fall on a frame.

- The step was made about a third faster without changing the slide: when one stone moves, the others are not looked at,
  and the small turn of the velocity is done by the first terms of sine and cosine. Bots try hundreds of slides a throw.
- A negative seed means a throw without the ice's whims: exercises for the hand and the bots' first look use it.

## The rules

- **"Four stones each and two on the ice from the start" was checked by a tournament** of two equal hands: one likes to
  knock everything out, the other plays all-round. The one that only hits wins about 41% (400 matches, ±2.5). So the
  two stones do their work, and hitting alone is not the best play.
- The very first match in a browser is on even ice: a beginner has enough to learn. After it every pond is random.
- One end lasts eight throws, so with a person on one side a match of four ends is some 34 throws. A slide takes
  8.0–8.9 s on the screen; with 9 s for a person's aim, up to 1.2 s for the bot's thought and the pauses that is an
  estimate of 8–9 minutes. Two ends take about half. **Nobody has measured it with a person yet.**

## The rivals

`npm run tournament`, 300 matches of four ends per pair (±2.6 points). The upper one should win 60–78%.

| Pair | Upper wins | Extra stones | Points by the last throw |
|---|---|---|---|
| Olia / Tymko | 78% | 13% | 65% |
| Panas / Olia | 70% | 10% | 60% |
| Hnat / Panas | 78% | 16% | 77% |
| Motria / Hnat | 76% | 19% | 85% |
| Lukash / Motria | 66% | 19% | 89% |
| Sofiia / Lukash | 65% | 24% | 91% |
| Ovsii / Sofiia | 66% | 32% | 94% |

- **What a position is worth is measured, not invented.** With a formula made up by hand (points now, nearness, guards)
  the hitter won 58% against all-round play: the formula did not see that a lone stone in the house will be knocked out.
  `tools/weights.ts` lets five players play, writes down each position and how its end finished, and fits a line. With
  that table the hitter fell to 41%.
- The task's errors of the hand were a guide; some were changed so that the steps hold together with the new judgement:
  Tymko is steadier (0.37 / 1.5 instead of 0.42 / 1.70), Lukash and Sofiia a little less steady, the watchman steadier.
  The manners also cost strength: Tymko never brushes, Panas misjudges by eye, Hnat loves to hit.
- A bot thinks in a worker until a deadline of 1.2 s and takes the best of what it has seen, so a slow TV gives a
  slightly weaker neighbour and not a longer wait. Ordinary computers need 10 ms, so the strength there is always the
  same. If the worker does not start, the page thinks itself.
- A bot brushes like a person: it sees the stone with an error of the eye, decides a few times a second and spends the
  same strength.

## The look

- **The owner's wish: light Ukrainian winter nature that does not draw attention from the game, no people in the
  picture, and it has to run on a weak TV.** So rivals are a name, a manner and an object, and the brush works by itself:
  its stick fades out above the ice.
- The rings are laundry blue, as on the walls of village houses. With the usual red ring a beet-red stone was lost in it,
  above all on the small map.
- The teams differ in the shape of the handle too: a gooseneck on one post, a bar on two. On the small map it is a dot
  and a dash.
- Fonts: Arsenal (headings, numbers) and Fixel Text (everything else), both made in Ukraine, both OFL with Cyrillic.

## Drawing fast

- The camera never turns or rolls, so a row of the screen is a straight line across the ice with one scale. The ground
  (ice, cracks, markings, snow, banks) is painted once from above and laid on the screen row by row, two pixels at a time:
  some 300 `drawImage` calls from one picture instead of long paths. The house has a finer picture of its own. Smaller
  copies are used far away, otherwise thin lines glitter.
- The sky with the far shore is one picture, reeds are seven pictures, a stone's body is an atlas for 20 heights of the
  eye. Live paths are only the handles, the broom, the brush, the band, the trace and the spin arrow.
- The picture has at most 2.4 million pixels, 1280×720 on a TV, and the browser stretches it. If a throw runs slower than
  46 frames a second, the next one is drawn with fewer pixels (`src/view/quality.ts`); the choice is remembered. Texts are
  ordinary HTML over it and stay sharp.

## Taken from Smalta

- The service worker, the Android app, the workflows and the way menus are walked with arrows; see the reasons in
  Smalta's own `docs/decisions.md`.
