A team is a list of roles that work one after another. Build it once and use it for every job it fits.

![The team library with a feature team, quick fixes, research and 3D art](../images/teams.webp)

## Create a team

Under **Teams**, press **+ New preset**. Start from a template or add roles yourself. A role has:

- **Responsibilities**, in a sentence or two
- **A job** (see below)
- **Rights**
- **A model and its effort**, and models that [take over](Models.md#fallback-models)

| Rights | For |
|---|---|
| **Read only** | Reviewers and researchers. They can still build and test in their copy. |
| **Workspace edits** | Roles that change files |
| **Full access** | Work outside the project folder. [Risky](Safety-and-data.md#full-access), so it asks you first. |

**Copy / override** gives one project its own version of a team.

## Tips

- **Let another model review.** Work should not be checked by the model that made it.
- **Keep small jobs small.** An engineer and a reviewer are enough for most fixes.
- **Use one model at several efforts:** high to plan, medium to build, low for quick fixes.

## Jobs

The job says what a role does. Its name does not matter.

![The list of jobs, starting with those that make something](../images/jobs.webp)

| Kind | What happens |
|---|---|
| **Makes** | Changes the work. Findings come back to it. |
| **Checks** | Passes the work or sends it back |
| **Tests** | Like checking, and runs the full test suite once |
| **Researches** | Delivers a report for the roles after it |

Add jobs of your own under **Teams → Jobs**, such as a translator or a legal reviewer. It does not have to be about software.

## How planners use your teams

Planners first decide which jobs are needed, then take roles from your library. If none fits, they propose a new team, and you choose its models before anything starts.

If a team finds during the work that someone is missing, it suggests a new line-up. You approve it with one click, change it, or keep the team.
