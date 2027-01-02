The page **Costs** shows what your work would cost at API prices, per project, model and day. It needs no quota source. The amounts are estimates, not your bill.

## Efficiency

Did a change make the work cheaper? **Costs → Efficiency** shows it.

![The cost per step for each day, with four changes and what each of them did](../images/efficiency.webp)

1. Change one thing, for example the effort of a role.
2. Press **+ Add change** and say what you did.
3. After some days, read the verdict. It compares the time before and after, role by role, and says when the difference can be chance.

**Cheaper steps are no gain if the work takes more of them,** or comes back more often. So the page shows that too.

### Rework

**Rework** is what an objective costs after the first review that sends it back. The page splits it, so that you see where to look:

![What finished objectives cost, split into first try, merging and rework](../images/rework.webp)

| Part | What it is | What may help |
|---|---|---|
| **Fixing** | The work on the findings | A clearer goal, or a better first try |
| **Checking again** | Reviews and tests of the fixes | Fewer rounds, or a smaller team |
| **Other rework** | Advice after several rounds, and helper sessions | |

**Why work came back** counts the reasons that reviewers gave in the last 7 days:

| Reason | What may help |
|---|---|
| **Bug** | More effort for the role that builds |
| **Missed requirement** | A list of what counts as done, with a check for each point |
| **Unclear plan** | A clearer goal, or a plan review |
| **Missing test or doc** | Name tests and documents in the list of what counts as done |

**Merging** is no rework: it combines the objective with other finished work and checks the result. Steps that were planned from the start are no rework either.

## Ideas

Above the changes you may find ideas that would save tokens, such as tools no session used in two weeks. They are worked out from your own sessions, without asking a model. **Try it** says what to do; Workstreams does not change DSH's settings itself.

## Waiting sessions

Claude keeps a conversation in memory for 5 minutes. A session that waits longer, for example for a full test run, pays for the whole conversation again at its next step.

**Keep waiting sessions ready** renews that memory every 4 minutes, for up to an hour. Each time costs about a twenty-fifth of what it saves, and nothing is added to the conversation. It starts no session and never goes on while you paused the work or the quota is used up.

It is on. You find it under **Settings → Work**, and what it cost and saved under **Costs → Efficiency**.

## What usually costs the most

- **Work that comes back.** A clear goal and a good list of what counts as done save more than a cheaper model.
- **Large teams for small jobs.** Every role reads the project again.
- **Long tool lists.** Every session reads the descriptions of all its tools at every step. For an MCP server with many tools, set `toolLoading: on-demand` in DSH: then a session sees one line for each and loads what it needs.
- **High effort everywhere.** Use it where the thinking happens.
