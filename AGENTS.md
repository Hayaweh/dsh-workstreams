# Workstreams

| Folder | What is in it |
|---|---|
| `src` | The plugin: `index.js` starts it, `client.js` is the page |
| `src/engine` | Board, plans, reviews and Git worktrees |
| `src/machines`, `src/quota`, `src/discord` | Other computers, quota and costs, Discord |
| `src/guards` | Rules for tools that reach outside a worktree |
| `docs` | [Design](docs/DESIGN.md), [interfaces](docs/INTERFACES.md) for other plugins, and the text of the wiki |
| `tools` | Draws the pictures, checks and publishes the wiki |

Tests are in `test`. DSH finds the entry points through `exports` in `package.json`.

Plain JavaScript modules for DeepSeek Harness, without a build step or dependencies. Read [docs/DESIGN.md](docs/DESIGN.md) for behaviour and [docs/INTERFACES.md](docs/INTERFACES.md) for what others build on.

- If `ROADMAP.md` exists, read it first. Update its checklist, validation evidence and next step when scope or progress changes. It is private and not in Git.
- Board data lives in `~/.dsh/workstreams`. Never put it, project names from it or tokens into this repository.
- Keep the interface documentation right when quota, model choice, import or tool rules change.
- Versions are `major.minor.fix`. A big new feature raises the minor number, everything else the fix number. Ask the owner before the major number changes.
- Give every version its points in `CHANGELOG.md`, under New, Better or Fixed. Users read them in a window after the update, so say what changes for them, not how it is built. A test fails when the version in `package.json` has none.
- **The wiki is part of a version.** Its pages are in `docs/wiki`: short, in plain words, with the labels the page uses. Change them together with the page. `node tools/pictures.mjs [name]` draws the pictures again from the made-up projects in `tools/sample.mjs` (look at them afterwards), `node tools/wiki.mjs` checks links, pictures and that every setting is explained, and `node tools/wiki.mjs publish` puts the pages online after `main` is pushed. Never edit the wiki on the website. The README stays at one picture and the essentials; everything else belongs in the wiki.
- Every click, hover, scroll, zoom, key press and new answer has 16 ms on an idle computer, on a board with thousands of objectives too. See [Speed of the page](docs/DESIGN.md#speed-of-the-page) before you add something to the page.
- Run `npm test` before a release. The tests must not reach the network.
- Push every version as soon as the full test suite passes, without asking. The owner's other computers take their updates from GitHub and may need it right away. Never push a version that is not installed and tested, or one whose suite failed.
