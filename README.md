# Workstreams for DeepSeek Harness

**Hand a whole piece of work to a team of AI agents, and stay the one who decides.**

Workstreams is a plugin for DeepSeek Harness (DSH), the desktop app in which AI models work on your files. In DSH, one session is one conversation: you ask, wait, check the result and ask again. Workstreams runs many of those sessions for you, as teams. You describe a goal, such as "add a shopping list to the recipe site". It is planned, built and reviewed, and a board shows what is running and what needs you.

- **Teams, not single chats.** An engineer builds, a reviewer checks, QA tries it out. Each on the model you choose.
- **Several jobs at once.** Every team works in its own copy of the project, so they do not get in each other's way. If a milestone is urgent, let planners split it for speed: many small objectives side by side, with QA only at checkpoints.
- **You stay in charge.** You approve the plan and accept the result. Your project changes only then, unless you switch on more freedom.
- **It keeps going.** Through review rounds, empty quotas and restarts, also while you are away. Discord can tell you when you are needed.

![The board, with the objectives of two projects in five columns: Backlog, To do, In progress, Needs attention and Accepted](docs/images/board.png)

*The pictures show made-up projects.*

## The right model for every role

Build a team once and use it for every job it fits. Each role has its own responsibilities, its own rights and its own model, from any provider you connected in DSH.

- **Mix models.** Let one model build and another one review, so that the work is not checked by the model that made it.
- **Or use one model at several efforts.** High effort to think out the approach, medium to build it, low for a quick fix. You spend your quota where it matters.
- **Name fallback models.** If a role's model is out of quota, the next one on its list takes over, so work does not stand still.
- **Decide who may change files.** For each role, you choose whether it can write to the workspace or only read it.
- **Say what each role does.** Every role has a job that makes, checks, tests or researches. Add jobs of your own, such as a translator or a legal reviewer, and planners use them.
- **Start from a template,** such as a feature team, 3D art or an investigation, and make it your own. A project can have its own version of a team.
- **The planner picks from your teams.** If none fits, it proposes a new one, which is saved for next time. It never chooses the model of a new team: you do, before anything starts.
- **A team can say who is missing.** If an engineer finds that the job needs a 3D artist, it suggests the new line-up and you approve it with one click.

![The team library: a feature team with an architect, an engineer and a reviewer, a team for quick fixes and a research team, each role with its own model and effort](docs/images/teams.png)

## Reviews with evidence

A reviewer names the version it checked, the tests it ran and what must change. The work goes back to the engineer and is reviewed again, by itself. If it still does not pass after a few rounds, you decide.

![A review that asks for changes: one finding that must be fixed, one idea, the tests that were run, and buttons to choose what happens next](docs/images/review.png)

- **Plans can be checked too.** Let a second model look at a plan before you do. It finds missing requirements, wrong claims about your project and objectives that would get in each other’s way, and the planner corrects them.
- **Small faults are not forgotten.** Reviews may let small gaps and ideas pass. When you accept the work, tick the ones you want fixed, and they become an objective in the backlog. Before that, a session can check which gaps are still real, and the team that did the work can fix the small faults it is able to fix.
- **The goal does not move.** Each plan says what counts as done. The team works by that list, the reviews judge by it, and only you can change it.
- **The same fix is not tried forever.** If a finding is unchanged after two fixes, an Adviser looks for another approach first. If that does not help either, you decide.
- **Long back and forth gets a fresh look.** If you allow many rounds, an Adviser reads the findings of all of them after every five and says why the work keeps coming back.

## Several teams at once

A goal that is too large for one team becomes a *milestone*. The planner splits it into *objectives*, each with its own team, and works out which ones must wait for others. The rest run at the same time.

In this example, saving a list came first. Two teams now build on it side by side, and the final check starts when both are done.

![A milestone with four objectives in three steps: the first is merged, the two in step 2 are running, and the one in step 3 waits for both](docs/images/milestone.png)

Every objective has its own copy of the project, so teams do not overwrite each other's files. [How it uses Git](#how-it-uses-git) explains this.

## Get the most out of your subscriptions

**Quota** shows what is left of each subscription and what it is worth at API prices. Work waits when a subscription runs low, and goes on by itself when there is quota again.

![The quota page for two subscriptions: what is left, what one percent is worth, what is kept free or kept for reviews, and pacing over the week](docs/images/quota.png)

- **Pace it.** Spread a subscription evenly over the week, or give each day a budget. Steps that are already running are never stopped for it.
- **Keep a share for reviews,** so that finished work does not wait for its check.
- **Share it between projects,** for example 70% and 30%. What one project does not need goes to the others.
- **See what still fits.** For each role and model: what a step costs on average, and how many more you can afford.

![A table of roles and models: how many more steps of each fit into what is left, and the average cost of one step](docs/images/fits.png)

For this page, Workstreams needs a *quota source*: a small plugin that reports what is left of your subscriptions. None is included, because every provider reports this differently. You can write one for the providers you use, or ask DSH to: [Interfaces](docs/INTERFACES.md#quota-source) describes the format, with a short example. Without one, sessions start without a limit, and fallback models have nothing to go by. The rest works the same.

**Costs** shows what the work would cost at API prices, per project, model and day. It needs no quota source.

Its page **Efficiency** shows whether the work gets cheaper. Tell it what you changed, and it compares the time before and after, role by role, and says when a difference can be chance. It also suggests what would save tokens, worked out from your own sessions without asking a model.

![The efficiency page: cost per step for each day, ideas with what they would save, and a change with the cost before and after it](docs/images/efficiency.png)

## Find out which model does the job best

Do you need the expensive model for this role? **Role statistics** shows how often the work of each role and model passes its review, and how long it usually takes. It also compares your reviewers: how often each model sends work back, how much it finds, and what that costs in time and quota.

![Role statistics: for each role and model, how many sessions passed or were sent back, and the usual time](docs/images/statistics.png)

## See where the time goes

The timeline shows when each role worked, across all your projects, and what held the work up: you, your quota, a free session or another objective. Inside each step you see how long its tests and other long commands ran, and how long it waited for its turn to test.

![The timeline of two projects, with overlapping bars for building and reviewing, short marks for tests, one objective that waits for the owner and one that waits for other objectives](docs/images/timeline.png)

## Leave it running

- **Ask one chat instead of reading every report.** Each project has a *lead* that knows its board, reports and files. Ask what is stuck or what should come next, and let it propose your next milestone. Nothing changes before you press **Do it**. The direction you keep there goes to every planner, and to every role that is told to follow it.
- **It can work while you are away.** Per project you switch on what may happen without a click: start approved plans, approve plans, approve other teams, accept results, fix small faults first, and turn known gaps into new objectives. All of it is off at first.
- **Decide from your phone.** Connect Discord, and you get a message when you are needed, with buttons to answer. If you allow it, you can also approve plans, permit a command and accept results there. Commands, plans and files stay private: the channel shows what is asked and why, and you open the rest for yourself.
- **Get a daily report** in Discord: what was finished, what it cost and where the time went, at a time you choose.
- **It survives a restart.** After a crash or restart, sessions go on where they stopped, and a question that waits for you stays open. If it is not clear what happened, the objective pauses and says so.

## Use your other computers

Let a laptop or a second PC take some of the sessions. Your main computer keeps the board, decides what starts, and merges. The other one runs the sessions it is given and sends the finished work back.

- **Work goes where it can run.** Workstreams reads from the files of a project which tools it needs, and gives a computer only work it has the tools for. Missing Node, Python, .NET, Godot or Blender? One press installs it there, into a folder of its own.
- **A single step can be bound to a computer.** A plan can ask for it, for example for a test that only makes sense on the laptop, and you can choose it under **Runs on** of each step.
- **You make the exceptions.** A project or a role never runs on a computer, or only on one. A role can also ask for a system, an amount of memory or a tag of your own, such as `headset`.
- **Nothing to steer over there.** Questions, permissions and messages pass through the board of your main computer.
- **It copes with a lost connection.** Sessions wait and go on by themselves when the contact is back. Take the laptop on a trip: pause it first, or just close it.
- **No accounts over there.** Sessions use the models of your main computer, with its sign-ins, quota and limits.

To add one, install DSH and Workstreams there, and open **Machines** on both. The main computer shows a code that you paste on the other one. Their versions of Workstreams may differ a little; the page says when one has to be updated, and can do it for you. They need a network in which the other computer can reach the main one, for example your home network or Tailscale. More computers give you more room for tests and builds, not more quota.

Sessions there use the tools, plugins and MCP servers of that computer. For tools that Workstreams cannot install, the Machines page gives you the command.

![The Machines page with twelve computers: what waits and why, a line for each working computer, and for each project what it needs and where it can run](docs/images/machines.png)

Not possible yet: projects with Git submodules, and opening a session that runs on the other computer from here.

## And also

- **Your project folder stays yours.** It changes only when finished work is merged.
- **You decide what goes first.** The queue shows what waits for a free session. Drag the important work to the top.
- **Answer in one place.** When a session has a question or needs permission for a command, you see it on the page of its objective, with its options, and answer there.
- **Step in at any time.** Send a message to a session while it works, with files if you like.
- **Heavy tests take turns.** Agents can queue for their full test runs, so that they do not slow each other down or fail each other's timing.
- **Conflicts are part of the job.** If two teams changed the same place, a session can resolve it before anything reaches your project. Simple ones in Markdown notes solve themselves.
- **Your PC stays yours.** Pause all work with one button when you need the PC, and resume it later where it was. A project, a milestone or one objective can be paused the same way, and a paused project stays out of the board and the timeline.
- **It stays fast.** The page draws only what is near the screen, so a large board is as quick as a small one.

## How it works

1. **You describe the goal.** A large goal is a *milestone*, a small one is an *objective*.
2. **A planning session proposes the work.** A milestone is split into objectives, with their order and a team for each. You change what you like and approve it.
3. **Teams do the work.** The roles of a team run one after another, for example Engineer then Reviewer. Each one is a new DSH session.
4. **You accept the result.** Only then is it merged into your project. If something is not right, write what should change and the Orchestrator plans the next steps.

It suits work that takes hours and is worth a plan and a review. For a quick question or a one-line fix, a normal DSH session is faster and uses less quota.

## How it uses Git

Every objective gets its own *worktree*: a second checkout of your repository, with its own files and its own branch. All worktrees are in one folder that you choose, outside your projects, and are named after the objective:

```text
C:\code\recipes                 your project folder
C:\Users\you\dsh-worktrees
├── WEB-3                       milestone, branch workstreams/WEB-3
├── WEB-5                       objective, branch workstreams/WEB-5
└── WEB-6                       objective, branch workstreams/WEB-6
```

1. **Start.** A worktree starts from the latest commit of your project, or of its milestone. Edits you have not committed stay out of it.
2. **Work.** When a role finishes its part, Workstreams commits the changes to the objective's branch.
3. **Check.** After each commit, it tests whether the branch still merges with your project, which includes everything merged meanwhile. If not, a session can resolve the conflict in the worktree.
4. **Merge.** Finished parts of a milestone are merged into the branch of the milestone. When you accept the result, it is merged into the branch that is open in your project folder.
5. **Clean up.** A day after the merge, the worktree is removed. The branch with its commits stays. Under **Settings → Folders** you choose the number of hours, or turn it off. Files that Git ignores, such as build output and logs, are deleted with the worktree. One with changes that are not committed, or that a program is using, is kept.

If the branch in your project folder is already on a remote such as GitHub, Workstreams pulls before new work starts and pushes after a merge into your project. It never force-pushes, and the `workstreams/` branches stay on your computer. You can turn this off per project under **Repository**.

## Before you install

- DSH Desktop. Developed and tested with 0.3.0-rc.5.
- Windows 10 or 11. macOS and Linux are untested.
- Git on the `PATH`, and projects that are Git repositories with at least one commit.
- At least one model provider connected in DSH.

Sessions use your model subscriptions or paid keys. **Without a [quota source](docs/INTERFACES.md#quota-source), Workstreams cannot tell how much is left, and nothing limits what it uses.** Choose which providers it may use under **Settings → Models**.

## Install

1. Clone this repository to a folder that can stay there: `git clone https://github.com/Hayaweh/dsh-workstreams.git`
2. In DSH, ask: "Install the local plugin bundle in `<that folder>`". DSH links the folder, so it must not be moved afterwards.
3. Open **Workstreams** in the sidebar. The first time, a tour starts by itself. Later you find it under **Settings → Updates**.

### Updates

When there is a new version, an **Update** button appears at the top right of every Workstreams page. Press it, and the new version is installed and started within seconds. Running sessions continue. A window then lists what is new, better and fixed since the version you had. If the new version does not start, the one before comes back and you see why.

Under **Settings → Updates** you can follow another branch or a fork, or turn this off. This needs Git. If you added Workstreams with DSH's own button instead of a clone, the first update makes a clone in `~/.dsh/workstreams/app` and uses that from then on. Files you changed or commits you made in that folder are never overwritten: the update stops and tells you.

Versions before 0.2.33 do not have the button yet. Update those once by hand: pull the repository, then turn the plugin off and on in DSH. From 0.2.2 or older, restart DSH instead.

## First steps

The tour covers these steps with the real controls:

1. **Settings → Folders → Worktree folder.** The default is `dsh-worktrees` in your user folder. DSH needs full control of this folder. Workstreams checks that and shows the fix if it is missing.
2. **Projects → Add project.** Choose the repository folder.
3. **Teams.** Save a team, for example Engineer then Reviewer, with a model for each role.
4. **New objective or milestone.** The blue button on the board and on each project. Choose Milestone, describe the result you want and press **Request plan**.
5. Check the plan, change what you like and press **Approve plan & start**.
6. When everything has passed, press **Accept & merge into project**.

## What you should know about safety

- You can give a role full access to your PC. This is off until you confirm a warning, and it is risky: nothing limits such a role, and reviewers do not see what it changes outside the project. Use it only where you must.
- Otherwise, worker sessions run in DSH's sandbox. **What they make does not once it is merged:** building or running your project runs their code with your rights.
- **Git hooks** in your project also run with your rights when Workstreams merges or pushes. If the work changes a hook, a script that a hook names or the setup of a hook tool such as Husky or Lefthook, the merge stops and you are asked first. This also counts for automatic merging.
- Workstreams does not follow what those scripts load in turn. If a hook runs your whole test suite, for example `npm test`, it runs changed test code. Leave automatic merging off in such a project if you want to see the code first.
- With syncing on, new commits from your Git remote are taken in as `git pull` would, without this check.

**Other computers.** Workstreams opens a port (47821) only while you add a computer or have one. The connection is encrypted, and every computer has a key of its own that you can withdraw. A computer that works for yours gets the source code of the projects you allow, and nothing of the others. It cannot see your board. Your accounts and keys stay on the main computer, and the other one can only use a model while a session of yours runs there with it. The main computer decides which prompts run there, so connect a computer only to one you trust. Roles with full access do not run there unless you allow it on that computer.

## Your data

- The board, usage totals and Discord settings are in `~/.dsh/workstreams`. They never go into this repository.
- The Discord bot token is kept in DSH's credential store.
- Workstreams sends short excerpts of project notes to the models you choose. You approve the excerpts first, and see what changed before a new version is used (**Project memory** in each project).
- Outside your model providers it contacts only Discord, if you connect it; your Git remotes, if syncing is on; the repository it gets its updates from, every two minutes unless you turn that off; and `openrouter.ai` for public model prices, for the cost estimates on the Costs page.

## Documentation

- [Interfaces](docs/INTERFACES.md): quota and budget data, model choice, importing a backlog, tool rules.
- [Design](docs/DESIGN.md): how parallel work, reviews and recovery behave, and why.

## Development

Plain JavaScript modules, without a build step or dependencies.

| Folder | What is in it |
|---|---|
| `src/index.js` | Start of the plugin in DSH |
| `src/client.js` | The page |
| `src/update.js` | Finds and installs new versions |
| `src/engine` | Board, milestones, reviews, Git worktrees, project notes, import and the test slot |
| `src/quota` | Quota, budget, usage totals and efficiency |
| `src/discord` | Messages, replies, buttons and the daily report |
| `src/guards` | Rules for tools that reach outside a worktree |
| `test` | The tests |

```
npm test
```

The tests use temporary Git repositories and a mock of DSH. They need no DSH, no network and no models. They take several minutes.

## Contributors

- [Hayaweh](https://github.com/Hayaweh): author
- **The LEGENDARY GERMAN QA**: testing

## Licence

[MIT](LICENSE)
