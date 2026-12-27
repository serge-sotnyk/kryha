# Decisions

Short notes on choices that are not obvious from the code.

## Physics

- The numbers and the order of operations come from the owner's test bench; the control throws are in
  `src/core/physics.test.ts`. A throw advances in ticks of 1/60 s (four steps of 1/240 s), and the brush changes only
  between ticks, so a throw is fully described by the aim, the length, the spin, a seed and a list of brush changes. A
  person's throw, a bot's throw, a replay and a saved match all go through the same `Slide`.
- The bench eased the brush once a frame, so its strength depended a little on the frame rate. Here it is eased once a
  tick with the same time constants.
- When the strength is used up, the brush eases out in about a tenth of a second and still works a little, as on the bench:
  4.6 s in all, not 4.5. Left as it is, the control throws rely on it.
- Between two ticks the picture moves the stones on along their speed. Without that a stone would jitter, because 1.7
  ticks fall on a frame.

- The step was made about a third faster without changing the slide: when one stone moves, the others are not looked at,
  and the small turn of the velocity is done by the first terms of sine and cosine. Bots try hundreds of slides a throw.
- A negative seed means a throw without the ice's whims: with it the bots work out where a throw goes on the whole.

## The rules

- **"Four stones each and two on the ice from the start" was checked by a tournament** of two equal hands: one likes to
  knock everything out, the other plays all-round. The one that only hits wins about 41% (400 matches, ±2.5). So the
  two stones do their work, and hitting alone is not the best play.
- The very first match in a browser is on even ice: a beginner has enough to learn. After it every pond is random.
- One end lasts eight throws, so with a person on one side a match of four ends is some 34 throws. A slide takes
  8.0–8.9 s on the screen; with 9 s for a person's aim, up to 1.2 s for the bot's thought and the pauses that is an
  estimate of 8–9 minutes. Two ends take about half. **Nobody has measured it with a person yet.**

- Two stones of different sides equally far from the centre (within 0.1 mm): neither is nearer, so nobody scores, and the
  last throw stays where it was, as after an empty end.
- A stone's place is rounded to 0.1 mm before anything is decided, so that a saved match and a replay decide the same.

## The rivals

`npm run tournament`, 300 matches of four ends per pair (±2.6 points), 600 for the first three (±1.8). The upper one
should win 60–78%.

| Pair | Upper wins | Extra stones | Points by the last throw |
|---|---|---|---|
| Olia / Tymko | 73% | 12% | 65% |
| Panas / Olia | 74% | 11% | 60% |
| Hnat / Panas | 76% | 16% | 76% |
| Motria / Hnat | 75% | 19% | 85% |
| Lukash / Motria | 67% | 19% | 89% |
| Sofiia / Lukash | 65% | 24% | 91% |
| Ovsii / Sofiia | 66% | 32% | 94% |

- **What a position is worth is measured, not invented.** With a formula made up by hand (points now, nearness, guards)
  the hitter won 58% against all-round play: the formula did not see that a lone stone in the house will be knocked out.
  `tools/weights.ts` lets five players play, writes down each position and how its end finished, and fits a line. With
  that table the hitter fell to 41%.
- The task's errors of the hand were a guide; some were changed so that the steps hold together with the new judgement:
  Tymko is steadier (0.36 / 1.45 instead of 0.42 / 1.70), Lukash and Sofiia a little less steady, the watchman steadier.
  The manners also cost strength: Tymko never brushes, Panas misjudges by eye, Hnat loves to hit.
- A bot thinks in a worker until a deadline of 1.2 s and takes the best of what it has seen, so a slow TV gives a
  slightly weaker neighbour and not a longer wait. Ordinary computers need 10 ms, so the strength there is always the
  same. If the worker is silent for 1.8 s, or fails, the page answers itself, after two such cases always.
- A bot throws within the same limits of the broom and the length as a person, its slips of the hand included.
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
- Checked with Chrome's emulation of protanopia, deuteranopia, tritanopia and of no colour at all: yellow stays light and
  beet-red dark, so the stones can be told apart in every one, and the small map has the dot and the dash as well.
- What lies on the ice must be seen in the picture and on the map alike. The log was once only on the map, and a stone
  bounced off nothing; it is now drawn with a few strokes among the stones.
- Fonts: Arsenal (headings, numbers) and Fixel Text (everything else), both made in Ukraine, both OFL with Cyrillic.

## Drawing fast

- The camera never turns or rolls, so a row of the screen is a straight line across the ice with one scale. The ground
  (ice, cracks, markings, snow, banks) is painted once from above and laid on the screen row by row, two pixels at a time:
  some 300 `drawImage` calls from one picture instead of long paths. The house has a finer picture of its own. Smaller
  copies are used far away, otherwise thin lines glitter.
- The sky with the far shore is one picture, reeds are seven pictures, a stone's body is an atlas for 20 heights of the
  eye. Live paths are only the handles, the broom, the brush, the band, the trace and the spin arrow.
- The picture has at most 2.4 million pixels, 1280×720 on a TV, and the browser stretches it. Texts are ordinary HTML over
  it and stay sharp.
- **An even step comes before many frames** (the owner, at the TV: "a steady 30 looks better than a ragged 50"). The task
  asked for 45 frames a second; the first version made the picture smaller to get there, and on the owner's TV that gave
  40–48 frames, now one beat of the screen long and now two. So `src/view/quality.ts` counts late frames, not frames. A TV
  that is uneven at 60 goes over to an even 30 with the same picture, in the menu, before the first throw; only if that
  is uneven too the picture gets smaller, after a throw. A phone or a computer gives up pixels first. The choice is
  remembered; anything but a TV tries one step better at the next start.
- Measured on the owner's TV (Xiaomi MiTV-MSSP1, Android 9, Mali-470, WebView 138). By the page's own clock 95% of the
  frames of a throw at 1280×720 are exactly two beats apart, with snowfall 70–91%, at 1024×576 with the same snowfall 99%.
  On the screen it is less even: 74–77% two beats apart, the rest one early or one late. The length of the step changes at
  37–43% of the frames; in the first version, once it had made the picture smaller, at 71%. A smaller picture hardly helps
  here (66, 75 and 80% at three sizes), and the owner found it good enough: the TV is the slowest case, not the main one.
- The graphics chip is what holds it: its thread is busy 98% of the time and works a third of it. No single part of the
  picture is to blame: without the ground, the sky, the reeds, the map or the snow it is as slow, and `ImageBitmap`
  instead of canvases or rows of three lines win next to nothing.
- To measure again: `adb reverse tcp:5199 tcp:5199`, `npx vite preview --port 5199`, open the page with `?tv=1` in the
  TV's WebView shell (`org.chromium.webview_shell`), which can be reached by the developer tools. When the frames were
  really shown: `dumpsys SurfaceFlinger --latency '<layer>'`. The shell drops colours like `#fbfbf8ed`, so the hint and the
  score have no background in it; in the app they have.

## Words, sound, what brings one back

- The owner does not know the rules of curling and asked for an introduction. So the first visit offers five short pages
  with pictures and five exercises, declined with one press; in a match one hint a turn is chosen from what lies on the
  ice (`src/game/hints.ts`). A hint tells what is worth doing, never how hard to throw. They can be switched off.
- To come back for: the notebook (matches against every neighbour, the pond of the day) and the replay of the throw that
  decided, both chosen by the owner. The throw that decided is the one
  that brought its side the most points in the count at that moment, or the winning extra stone.
- The language, the music and the sounds are on the very first screen, in the main menu and in the menu of a match, not only in the
  settings: whoever gets the wrong language must be able to change it without reading it. So the button carries the name of
  the other language in that language. The music and the sounds are switched apart, for the owner likes the sounds and gets
  tired of the music; the note is also over the ice, beside the menu button. A TV has no buttons there: Back, then the
  note. `M` walks through three states: no music, silence, everything.
- Back leaves the rules at once from any page, and the exercises that one came to from the rules lead to the menu too. A
  way back page by page made the owner press Esc five times; "Previous" is there for that.
- Rivals say a line now and then, not at every throw and never the same twice running, about what the throw was meant for.
- Music: `src/audio/tunes.ts` has nine melodies of our own, some written down and some made up on the spot, for four
  computed instruments (`voices.ts`). The first one, "evening", is authentic but sad when it goes on for long. The game
  plays by turns those in `CHOSEN`, the ones the owner has heard and approved (all nine so far, at the tempo as written),
  ordered so that neighbours differ, with 5–10 seconds of quiet in between. An agent cannot hear them: `npm run music`
  opens the stand where the owner listens and marks; the marks are in `.music/marks.json`.
- The music fades out in a tenth of a second when a stone starts and comes back a second or more after it stops, from the
  phrase where it was cut: between two throws there is time for one or two phrases, so a melody is a row of short ones.
- On the owner's TV a string takes 35 ms to compute, a bell 20 and a note of the pipe 70–130, once in a session. So the
  sounds of a melody are made one by one, 0.3 s apart, in the pause before it and never while a stone slides.
- `level` in a melody makes them equally loud: measured in a rendering with the bass taken down below 400 Hz. "Thaw" is 3 dB
  lower on purpose: the owner found that its pipe may get in the way of the game.

## Checks in the browser

- `npm run e2e` speeds matches up (`App.rush`); the slide itself stays the same, only more ticks fall on a frame.
- It plays whole matches with the mouse, a finger, the keyboard and a remote, and on 8 screens and 3 TVs in both languages
  it checks that nothing scrolls, is cut off, lies on other words or covers the stone.

## Known and left

- After an update of the installed game in one tab, another tab that is still open and has not played a rival yet may not
  find its old worker file when offline. The page then thinks itself; a reload cures it.

## Taken from Smalta

- The service worker, the Android app, the workflows and the way menus are walked with arrows; see the reasons in
  Smalta's own `docs/decisions.md`.

## What only the owner can check

- How the even 30 frames a second look on the TV; the numbers are in "Drawing fast".
- The feel of a throw with a finger on a real phone and with the real remote: are the steps of a held arrow right?
- The sounds and the music by ear: the hum against the hits, and whether the music is a pleasure or a nuisance.
- The length of a match with a living person (the estimate is 8–9 minutes for four ends).
- Whether the rivals feel as strong as the tournament says, and whether Tymko can be beaten in the first match.
