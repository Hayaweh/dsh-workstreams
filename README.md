# Workstreams for DeepSeek Harness

**Hand a whole piece of work to a team of AI agents, and stay the one who decides.**

Workstreams is a plugin for DeepSeek Harness (DSH), the desktop app in which AI models work on your files. In DSH, one session is one conversation: you ask, wait, check the result and ask again. Workstreams runs many of those sessions for you. You describe a goal, such as "add a shopping list to the recipe site". One session plans it, others build it, and others review what was built. A board shows what is running and what needs you.

![The board, with two projects and their objectives in four columns: Backlog, In progress, Needs attention and Accepted](docs/images/board.png)

*The pictures show made-up projects.*

## How it works

1. **You describe the goal.** A large goal is a *milestone*, a small one is an *objective*.
2. **A planning session proposes the work.** A milestone is split into objectives, with their order and a team for each. You change what you like and approve it.
3. **Teams do the work.** A team is a list of roles that run one after another, for example Engineer then Reviewer. Each role is a new DSH session with the model you chose for it.
4. **Reviewers check it.** They cannot edit files. If something must change, the work goes back to the engineer and is reviewed again. If it still does not pass after a few rounds, you decide.
5. **You accept the result.** Only then is it merged into your project.

![A review that asks for changes: one finding that must be fixed, one idea, the tests that were run, and buttons to choose what happens next](docs/images/review.png)

## Why use it

- **Your project folder stays yours.** Every objective works in its own Git worktree, a separate copy of the project. Your folder changes only when finished work is merged.
- **The work is not checked by the one who made it.** You can give the reviewer a different model. Its report names the version it checked, the tests it ran and what must change.
- **Several at once.** Independent objectives run beside each other. Conflicts between them are found early and can be resolved by a session.
- **Quota aware.** Work waits when a subscription runs low, and goes on by itself. You can keep a share for reviews.
- **It survives a restart.** After a crash or restart, sessions go on where they stopped. If it is not clear what happened, the objective pauses and says so.
- **Unattended, if you want.** Per project you choose how far it goes without a click: start approved plans, approve plans too, or also merge. This is off at first.
- **Discord, if you want.** Messages when you are needed, with buttons to answer.

It suits work that takes hours and is worth a plan and a review. For a quick question or a one-line fix, a normal DSH session is faster and uses less quota.

## Before you install

- DSH Desktop. Developed and tested with 0.3.0-rc.4.
- Windows 10 or 11. macOS and Linux are untested.
- Git on the `PATH`, and projects that are Git repositories with at least one commit.
- At least one model provider connected in DSH.

Sessions use your model subscriptions or paid keys. **Without a quota source, Workstreams cannot tell what a model costs or how much is left.** Choose which providers it may use under **Settings → Models**.

## Install

1. Clone this repository to a folder that can stay there: `git clone https://github.com/Hayaweh/dsh-workstreams.git`
2. In DSH, ask: "Install the local plugin bundle in `<that folder>`". DSH links the folder, so it must not be moved afterwards.
3. Open **Workstreams** in the sidebar. The first time, a tour starts by itself. Later you find it under **Tour**.

To update, pull the repository, then turn the plugin off and on in DSH. Running sessions continue.

## First steps

The tour covers these steps with the real controls:

1. **Settings → Worktree folder.** The default is `dsh-worktrees` in your user folder. DSH needs full control of this folder. Workstreams checks that and shows the fix if it is missing.
2. **Projects → Add project.** Choose the repository folder.
3. **Teams.** Save a team, for example Engineer then Reviewer, with a model for each role.
4. **Projects → Milestone.** Describe the result you want and press **Request plan**.
5. Check the plan, change what you like and press **Approve plan & start**.
6. When everything has passed, press **Accept & merge into project**.

## What you should know about safety

- Worker sessions run in DSH's sandbox. **What they make does not once it is merged:** building or running your project runs their code with your rights.
- **Git hooks** in your project also run with your rights when Workstreams merges or pushes. If the work changes a hook, a script that a hook names or the setup of a hook tool such as Husky or Lefthook, the merge stops and you are asked first. This also counts for automatic merging.
- Workstreams does not follow what those scripts load in turn. If a hook runs your whole test suite, for example `npm test`, it runs changed test code. Leave automatic merging off in such a project if you want to see the code first.
- With syncing on, new commits from your Git remote are taken in as `git pull` would, without this check.

## Your data

- The board, usage totals and Discord settings are in `~/.dsh/workstreams`. They never go into this repository.
- The Discord bot token is kept in DSH's credential store.
- Workstreams sends short excerpts of project notes to the models you choose. You approve the excerpts first.
- Outside your model providers it contacts only Discord, if you connect it; your Git remotes, if syncing is on; and `openrouter.ai` for public model prices, for the cost estimates on the Usage page.

## Documentation

- [Interfaces](docs/INTERFACES.md): quota and budget data, model choice, importing a backlog, tool rules.
- [Design](docs/DESIGN.md): how parallel work, reviews and recovery behave, and why.

## Development

Plain JavaScript modules, without a build step or dependencies.

```
npm test
```

The tests use temporary Git repositories and a mock of DSH. They need no DSH, no network and no models. They take several minutes.

## Licence

[MIT](LICENSE)
