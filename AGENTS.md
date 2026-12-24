# Workstreams

Code is in `src`, tests are in `test`; the README lists the folders. DSH finds the entry points through `exports` in `package.json`.

Plain JavaScript modules for DeepSeek Harness, without a build step or dependencies. Read [docs/DESIGN.md](docs/DESIGN.md) for behaviour and [docs/INTERFACES.md](docs/INTERFACES.md) for what others build on.

- If `ROADMAP.md` exists, read it first. Update its checklist, validation evidence and next step when scope or progress changes. It is private and not in Git.
- Board data lives in `~/.dsh/workstreams`. Never put it, project names from it or tokens into this repository.
- Keep the interface documentation right when quota, model choice, import or tool rules change.
- Give every version its points in `CHANGELOG.md`, under New, Better or Fixed. Users read them in a window after the update, so say what changes for them, not how it is built. A test fails when the version in `package.json` has none.
- Run `npm test` before a release. The tests must not reach the network.
