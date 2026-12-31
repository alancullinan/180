# 180

A darts scoreboard for phone and iPad, and a place to learn new games. It installs to the Home Screen and works offline.

Games: 501/301, Cricket, Killer and Shanghai, each with a rules card and optional tips during play.

There is no build step. Everything is plain HTML, CSS and JavaScript.

| File | What it does |
|---|---|
| `engine.js` | Scoring rules. A game is a list of inputs that gets replayed, so undo and resume need no extra code |
| `games.js` | Rules cards, options and game finder details |
| `app.js`, `style.css` | Screens and layout |
| `sw.js` | Offline support |

## Run and test

    npm start               # http://localhost:8180
    npm test                # rules and version checks
    npm run test:browser    # play-throughs, layouts, offline, updates (needs Playwright)

## Release

Bump the number in `CACHE_NAME` in `sw.js` and every `?v=` in `index.html` to match. `npm test` fails if they disagree.

## Add a game

Add its rules to `engine.js` (`init`, `apply`, `coach`), its card to `games.js`, and an input pad in `app.js`.
