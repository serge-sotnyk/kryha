# Kryha

**English** · [Українська](README.uk.md)

A curling duel on a frozen village pond. Draw the stone back like a slingshot, choose where it turns, let go, and brush
the ice in front of it. Four stones each in an end; the stone nearest to the centre takes the points. A match takes
about ten minutes, a short one about five.

**Play: <https://serge-sotnyk.github.io/kryha/>**

![A yellow stone slides towards the house, the brush sweeps the ice in front of it](docs/screenshots/en/brush.jpg)

- Eight neighbours to play against, each with a way of playing, or two people on one device.
- Every match has its own pond: snow, black ice, a slope, a log or a clump of reeds. The pond of the day is the same for
  everybody.
- The rules on five short pages, five exercises, and hints during a match. No knowledge of curling is needed.
- A notebook of matches won and lost, and a replay of the throw that decided.
- Computers, phones, tablets and TVs; can be installed and then works offline. Ukrainian and English.
- No accounts, no trackers, no requests to other servers. The settings, the notebook and the unfinished match are kept in
  the browser.
- A link such as `?seed=123&rival=4` opens the same pond and rival for anyone; `&ends=2` makes the match short.

<p>
  <img src="docs/screenshots/en/aim.jpg" width="74%" alt="Before a throw: the broom shows where to aim, the scale on the left shows the strength; snow and a log lie on the ice">
  <img src="docs/screenshots/en/rivals.png" width="23.2%" alt="Choosing a rival on a phone: eight neighbours and the score with each">
</p>

## Controls

| | Throw | Brush |
|---|---|---|
| Mouse | drag down and aside, let go; `Shift` for a finer move; the wheel or the right button for the spin | move quickly to and fro; slanted to steer |
| Touch | drag down and aside, let go; three buttons for the spin | rub quickly to and fro; slanted to steer |
| Keyboard | `←` `→` broom, `↑` `↓` strength, with `Shift` finer; `Q` `W` `E` spin; `Enter` throws | hold `↑` or the space bar; `←` `→` to steer |
| TV remote | `←` `→` spin, OK, then the arrows for the broom and the strength, OK throws | hold `↑` or OK; `←` `→` to steer |

`Esc` or Back opens the menu. `M` turns off the music, then the sounds, then turns everything on again. The language, the
music and the sounds have buttons in the main menu, and the music has one over the ice too. Hold any button while a
rival's stone slides to see it twice as fast.

## Development

Needs Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | development server, the address is printed |
| `npm run dev:lan` | the same, open to phones and TVs in the local network |
| `npm test` | unit tests |
| `npm run build` | type check and build into `dist/` |
| `npm run preview` | serves `dist/`; the service worker (offline play) exists only here |
| `npm run e2e` | plays the built game in Google Chrome with every kind of control on every screen size, about a minute and a half; screenshots go to `.e2e/`; `-- remote touch` runs a part |
| `npm run tournament` | plays the rivals against each other; `-- --pair 3 --games 100` for a part |
| `npx tsx tools/weights.ts` | measures what a position is worth to the bots |
| `npm run music` | a page to listen to all the melodies and to mark which of them fit; the marks go to `.music/` |
| `npm run icons` | draws the icons and the TV banner again (needs Google Chrome); the results are committed |
| `npm run screenshots` | takes the pictures on this page again from the built game (needs Google Chrome); the results are committed |

`?tv=1` turns on the TV layout (large text, margins, the remote's hints) in any browser. `?fps=1`, or "Frames per second"
in the settings, shows the frame rate, the slowest frame and the size of the picture.

### Layout of the code

| Path | Contents |
|---|---|
| `src/core/` | physics, rules, ponds, bots, the record of a match; no browser in it |
| `src/game/` | a match and an exercise in progress, the bot worker, hints, what is saved |
| `src/view/` | the picture: the camera, the ice, the far shore, the stones, the small map |
| `src/ui/` | menus, controls, the layout for every screen, all the texts |
| `src/audio/` | sounds and music, all computed |
| `src/platform/` | installed app, updates, full screen |
| `tools/` | tournament, browser checks, icons, pictures, service worker, the stand for the melodies |
| `android/` | the Android app |

Rules for agents that work here: [AGENTS.md](AGENTS.md). Why things are the way they are:
[docs/decisions.md](docs/decisions.md).

## Publishing

Every push to `main` publishes the site to GitHub Pages (`.github/workflows/pages.yml`). The site is built for the path
`/kryha/`. The domain is shared with other projects, so everything stored in the browser has a name that starts with
`kryha`, and the service worker removes only its own old caches. A new version downloads in the background and is
switched to at the next start, or with "Update the game" in the settings.

## Android app (TV, phone, tablet)

`android/` is the built site in a full-screen WebView. GitHub Actions builds it (`.github/workflows/android.yml`): open
the latest run of the *Android* workflow and download `kryha.apk`. To install it on a TV, copy the file to a USB stick and
open it with a file manager, or use the network:

```bash
adb connect <the TV's address>
adb install -r kryha.apk
```

The APK is signed with a key that lies in this repository, `android/app/sideload.p12` (password `android`). **It is public
on purpose**: it only lets a newer APK install over an older one and keep what is saved. Anyone can sign an APK with it,
so install only files you built yourself or took from this repository's own workflow runs, and do not use the key for a
store.

## Licence

The code, graphics and sounds are under the [MIT licence](LICENSE). The fonts are
[Arsenal](https://github.com/alexeiva/Arsenal) and [Fixel](https://github.com/MacPaw/Fixel), both under the SIL Open Font
License; its texts are next to the files in `src/assets/fonts/`.
