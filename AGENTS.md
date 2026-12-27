# Kryha

A curling duel on a frozen village pond, for browsers, phones and TVs. Rules for every agent that works here (Claude,
Codex and others); `CLAUDE.md` only points at this file, so change the rules here.

- What to build and why: `TASK.md` (in Ukrainian; the owner's assignment). It and `prototype.html`, the test bench of the
  throw, are only on the owner's computer, not in git.
- How to run it: `README.md`, and the same in Ukrainian in `README.uk.md`.
- Why things are the way they are: `docs/decisions.md`. Read it before changing anything it mentions, and add a short
  entry for every decision that is not obvious from the code.

## Rules of the house

- Code, comments, commits and `README.md` in English; `README.uk.md` says the same in Ukrainian, so change both together
  (`npm run screenshots` after a build renews their pictures). The game's text is in Ukrainian and English, all of it in
  `src/ui/i18n.ts`. Talk to the owner in Ukrainian.
- `src/core/` never touches the browser: physics, rules, ponds, bots, the record of a match. The rules of the game live
  only there.
- Physics is a fixed step with numbers tuned by hand. The control throws in `src/core/physics.test.ts` must keep passing;
  do not change a number without saying why in `docs/decisions.md`.
- No runtime dependencies and no game engines: TypeScript, Vite, Canvas 2D.
- No third-party pictures, sounds or melodies, no requests to other servers. Fonts: a free licence, with Cyrillic, in the
  repository.
- TVs are slow and run an old WebView. The build target is Chrome 90: no newer CSS or JS without a fallback
  (`roundRect`, `Array.at`, `:has`, container queries, `color-mix`, `dvh` alone...). In a frame, draw ready pictures and
  a few simple shapes; no patterns, shadows, filters or long paths. An even pace matters more than many frames.
- Everything stored in the browser starts with `kryha` (the origin is shared with other projects).
- The whole game must be playable with arrows, OK (Enter) and Back (Esc) only, and fit every screen from 360×640 to
  1920×1080 without scrolling. No button may cover the player's stone.
- The path of a throw is never shown before the throw. No careers, shops, currencies, daily rewards, online records,
  accounts, ads or tracking.
- No people in the picture: rivals are a name, a manner of play and an object. The landscape stays light and quiet; the
  stones, the ice and the markings come first.
- `../smalta` is the owner's earlier game. Read it and copy from it, never change it, and do not take its look.

## Checks

- `npm test` and `npm run build` (includes the type check) before every commit.
- `npm run e2e` after a build, when screens, controls or drawing changed (`-- remote touch` runs a part). Look at the
  screenshots in `.e2e/` too.
- `npm run tournament` after any change to physics, ponds or bots; compare with the table in `docs/decisions.md`.
- Say plainly what was not checked. Nobody but the owner can judge the feel of a throw, the sound by ear, or the speed
  on a TV.

## Git

- Work goes straight to `main`; every push publishes the site and builds the APK. Do not push with failing checks.
