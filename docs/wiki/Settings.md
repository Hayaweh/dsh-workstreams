These are the settings for everything. Each [project](#project-settings) has its own as well, and limits for subscriptions are on the page [Quota](Quota.md).

![The settings for work, with sessions, reviews and tests](../images/settings.webp)

## Work

| Setting | At first | Meaning |
|---|---|---|
| **Sessions at once** | 2 | How many sessions work at the same time, across all projects |
| **Extra review rounds** | 2 | How often work goes back by itself before you decide |
| **Extra rounds for a plan** | 2 | The same for a plan that is being checked |
| **Fresh look after so many rounds** | 5 | When an [Adviser](Reviews.md#no-endless-loops) reads all findings together |
| **Check known gaps before you get the list** | On | Removes what is already fixed or named twice |
| **Full test runs at once** | 1 | More means less waiting, but can upset tests that measure speed |
| **Longest full test run** | 60 minutes | A longer run is stopped, but only when others wait |
| **Windows of sessions** | No preference | The monitor on which sessions may open windows, see [Your screen](Safety-and-data.md#your-screen) |
| **Start page** | Board | What Workstreams opens with |

**How many sessions?** Start with 2. Raise it if your PC stays quick and work waits for a free session.

## Models

- **Default planner:** the model that plans
- **Default plan reviewer:** the model that checks plans, if you want one
- **Integrator:** the model that combines work after a conflict, if it should not be the one that did the work
- **Adviser** and **Gap checker:** the models of these two, if they should not be those of the reviewers ([what they do](Glossary.md))
- **Providers:** which ones may be used
- **Models without quota data:** whether they are offered
- **What models may do:** switch off a model, or only its pictures or sound ([more](Models.md#what-models-may-do))
- **Limits:** opens the limits on the page Quota

More under [Models](Models.md).

## Folders

- **Worktree folder:** where the copies of your projects are. It must be outside every repository.
- **Clean up worktrees:** removes the copy of finished work, 24 hours after the merge at first. The branch and reports stay.

## Discord

- **Connect your bot:** the token of your bot
- **When you are needed** and **Progress:** the channels for messages
- **What the channel shows:** how much of a request everybody can read
- **Who is tagged and may answer:** people and their rights
- **One message a day:** the daily report and its time

How to set it up: [Discord](Discord.md).

## Updates

How [new versions](Install-and-update.md#update) are installed, the **Tour** and a link to this **Wiki**.

## Project settings

Open a project, then **Project settings**:

- **How work runs**
  - **Split for speed:** [many small objectives](Plans-and-milestones.md#split-for-speed) that run side by side, and the most objectives in a plan
  - **Review while building:** the reviewer checks [finished parts](Reviews.md#review-while-building) while the work goes on
  - **Test at the same time:** tests on [several computers](Other-computers.md) start together
- **Unattended work:** what happens [without a click](Automation.md)
- **Roles:** the roles planners can choose from
- **General**
  - **Main branch:** where new work [starts and goes back to](Git.md#the-main-branch)
  - **Sync with the remote:** whether the project matches GitHub or another remote, and **Sync now**
  - **Sync by itself:** [pulls and pushes](Git.md#syncing) without a click
  - **Acronym:** the start of new IDs, such as WEB
  - **Remove this project:** your folder and branches stay

Next to it, **Project memory** holds the excerpts of your notes that planners get. You decide once whether they may be used, and they follow your notes from then on.
