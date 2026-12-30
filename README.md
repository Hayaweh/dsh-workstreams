# Workstreams for DeepSeek Harness

**Hand a whole piece of work to a team of AI agents, and stay the one who decides.**

Workstreams is a plugin for DeepSeek Harness (DSH). You describe a goal, such as "add a shopping list to the recipe site". Agents plan it, build it and check each other's work, and a board shows what is running and what needs you.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/board-light.webp">
  <img alt="The board with five columns: Backlog, To do, In progress, Needs attention and Accepted" src="docs/images/board.webp">
</picture>

- **Teams, not single chats.** An engineer builds, a reviewer checks, QA tries it out. Each on the model you choose.
- **Several jobs at once.** Every team works in its own copy of your project.
- **You decide.** You approve the plan and accept the result. Your project changes only then, unless you allow more.
- **It keeps going.** Through review rounds, empty quotas and restarts, also while you are away.

**[Read the wiki](https://github.com/Hayaweh/dsh-workstreams/wiki)** for everything it can do, or [start with your first milestone](https://github.com/Hayaweh/dsh-workstreams/wiki/First-milestone).

## Big goals become small jobs

A planner splits a milestone into objectives and gives each one a team. What can run side by side does, and the parts come together when they pass their reviews. [More](https://github.com/Hayaweh/dsh-workstreams/wiki/Plans-and-milestones)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/milestone-light.webp">
  <img alt="A milestone in three steps: the first objective is merged, two are running, and the last one waits for both" src="docs/images/milestone.webp">
</picture>

## Reviews you can check

A reviewer names the version it checked, the tests it ran and what has to change. The team fixes that by itself, and you are asked when it does not get there. [More](https://github.com/Hayaweh/dsh-workstreams/wiki/Reviews)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/review-light.webp">
  <img alt="A review that asks for changes, with one finding to fix, one idea, the tests and the buttons to choose from" src="docs/images/review.webp">
</picture>

## Subscriptions that last the week

See what is left, keep some for reviews and spread the rest up to the reset. Work that runs out of quota waits and goes on by itself. This needs a small extra plugin, a [quota source](https://github.com/Hayaweh/dsh-workstreams/wiki/Quota#quota-source). [More](https://github.com/Hayaweh/dsh-workstreams/wiki/Quota)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/quota-light.webp">
  <img alt="Two subscriptions with what is left, what one percent is worth, limits and pacing" src="docs/images/quota.webp">
</picture>

*The pictures show made-up projects.*

## And also

- [A lead for each project](https://github.com/Hayaweh/dsh-workstreams/wiki/Lead-and-direction): ask what is stuck and what should come next
- [Discord](https://github.com/Hayaweh/dsh-workstreams/wiki/Discord): answer from your phone
- [Other computers](https://github.com/Hayaweh/dsh-workstreams/wiki/Other-computers): let a laptop or second PC run some of the sessions
- [Statistics](https://github.com/Hayaweh/dsh-workstreams/wiki/Timeline-and-statistics) and [costs](https://github.com/Hayaweh/dsh-workstreams/wiki/Costs): which model does which job best, and what it costs
- [Automation](https://github.com/Hayaweh/dsh-workstreams/wiki/Automation): choose what may happen without a click

## Install

You need DSH Desktop with a model provider, Windows 10 or 11, and Git. macOS and Linux are untested. The current version is tested with DSH 0.4.0-rc.2.

1. Clone this repository to a folder that can stay where it is:
   ```
   git clone https://github.com/Hayaweh/dsh-workstreams.git
   ```
2. In a DSH chat, write: *Install the local plugin bundle in `<that folder>`*.
3. Open **Workstreams** in the sidebar. A tour shows you the first steps.

Later versions install with one click. [More](https://github.com/Hayaweh/dsh-workstreams/wiki/Install-and-update)

## Before you start

- **It uses your subscriptions or paid keys.** Without a quota source, nothing limits how much. Choose which providers it may use under **Settings → Models**.
- **Sessions run in DSH's sandbox, but their result does not.** Building or running merged work runs its code with your rights.
- **Your work goes to the model providers you choose.** The wiki lists [everything that leaves your computer](https://github.com/Hayaweh/dsh-workstreams/wiki/Safety-and-data).

## Development

Plain JavaScript, without a build step or dependencies. `npm test` runs all tests. They need no DSH, no network and no models, and take several minutes.

| Folder | What is in it |
|---|---|
| `src` | The plugin: `index.js` starts it, `client.js` is the page |
| `src/engine` | Board, plans, reviews and Git worktrees |
| `src/machines`, `src/quota`, `src/discord` | Other computers, quota and costs, Discord |
| `src/guards` | Rules for tools that reach outside a worktree |
| `docs` | [Design](docs/DESIGN.md), [interfaces](docs/INTERFACES.md) for other plugins, and the text of the wiki |
| `tools` | Draws the pictures, checks and publishes the wiki |

## Contributors

- [Hayaweh](https://github.com/Hayaweh): author
- **The LEGENDARY GERMAN QA**: testing

## Licence

[MIT](LICENSE)
