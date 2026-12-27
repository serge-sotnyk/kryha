# Kryha

A curling duel on a frozen village pond, for browsers, phones and TVs. Draw the stone back like a slingshot, let go, and
brush the ice in front of it.

**Play: <https://serge-sotnyk.github.io/kryha/>**

The game is being built; so far there are the throw, the brush and the exercises.

## Development

Needs Node.js 22 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the unit tests, `npm run build` checks the types and builds into `dist/`. Why things are the way they are:
[docs/decisions.md](docs/decisions.md).

## Licence

The code, graphics and sounds are under the [MIT licence](LICENSE). The fonts are
[Arsenal](https://github.com/alexeiva/Arsenal) and [Fixel](https://github.com/MacPaw/Fixel), both under the SIL Open Font
License; its texts are next to the files in `src/assets/fonts/`.
