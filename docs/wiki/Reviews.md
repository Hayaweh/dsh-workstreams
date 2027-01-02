A reviewer names the version it checked, the tests it ran and what has to change. Reviewers never change the work themselves.

![A review that asks for changes, with one finding to fix, one idea, the tests and the buttons to choose from](../images/review.webp)

## Before a review

With **Check own work first**, the session that did the work looks at it once more before anyone else does. It goes through what counts as done, looks for what its change could break, and fixes what it finds. Its report then has a part **Self-check**.

It is on for every project and takes a few more steps. Turn it off under **Project settings → How work runs** if your work is small and rarely comes back.

## What happens after a review

- **Passed:** the next role starts, or the work waits for you to accept it.
- **Changes needed:** the role that did the work fixes them, then the review runs again. All by itself.
- **Still not right after a few rounds:** you decide. You can run one more round, continue anyway, or let another model try.

The number of extra rounds is under **Settings → Work**, 2 at first.

## Review while building

Usually the reviewer starts when everything is built. With **Review while building**, under **Project settings → How work runs**, it checks finished parts while the work goes on.

![Three groups of points: the first has passed, the second is being checked, the end is still open](../images/gates.webp)

- **Gates:** the planner sorts what counts as done into up to four groups. A check follows after each one, and the last group belongs to the final review. Change them in the plan, or before the work starts.
- **Findings** go straight to the session that builds. It fixes them before it goes on to the next gate.
- **A gate that has passed** is checked again only if its files change later.
- **Nothing waits:** without a free place, without quota or if the reviewer stops, the work goes on and everything is checked at the end.

The reviewer works in its own copy of the code, with everything that was built so far. The copy is deleted after the final review. It needs a team where a reviewer follows directly after the role that builds, and both run on this computer.

Good for work with several parts that build on each other. For small work, the usual review costs less.

## No endless loops

- **The same finding after two fixes?** An Adviser looks for another approach first. If that does not help, you decide.
- **Many rounds?** After every five, an Adviser reads all findings together and says why the work keeps coming back.

## Findings

| Label | Meaning |
|---|---|
| **Must fix** | Sends the work back |
| **Should** | A small fault. The work can pass with it. |
| **Idea** | A suggestion |

Each finding also has a reason: **Bug**, **Missed requirement**, **Unclear plan**, or **Missing test or doc**. [Costs → Efficiency](Costs.md#rework) counts them.

## Known gaps

What a review lets pass is not lost. You get it as a list when the work is finished.

![Four known gaps, three of them chosen to be fixed](../images/gaps.webp)

- **Fix gaps now:** the same team fixes what it is able to, and the reviews check it.
- **Accept:** the gaps you ticked become one objective in the backlog.
- **Close:** the gaps you ticked come off the list, and nothing is made for them. This also works long after the work was accepted. **Put it back** is under **Taken off the list**.
- **Ask the lead to clean up:** it compares the gaps of all finished work with the project as it is now, and proposes which ones to close, with a reason for each.
- Before you see the list, one session removes what is already fixed or named twice. You can turn this off under **Settings → Work**.

To have small faults fixed without asking, see [Automation](Automation.md).

## Tests

Full test runs take turns, so that they do not slow each other down. How many may run at once is under **Settings → Work**. One is safest if your tests measure speed.
