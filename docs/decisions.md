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
