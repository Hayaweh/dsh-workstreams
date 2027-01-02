Did everything go the way you set it? Workstreams checks itself, without using quota. When something is off, the **Audit** tab gets an amber mark with a number.

![The Audit page with one finding, and below it how each objective went](../images/audit.webp)

## To look at

Each finding says what was expected, what happened and whether anything may be missing.

- **Seen** takes it off the mark. It comes back only if it happens again or gets worse.
- **Copy report** copies everything about it, for example to report a fault.

A finding that solves itself moves to **Seen or solved**.

## As set?

One line for every open objective, and for those accepted in the last seven days. Select one to see its models, rights, reviews and commits.

- **As set:** everything agrees.
- **Something off:** there is, or was, a finding.
- **Not finished yet:** something is still to come or was not looked at yet.

A fallback model that took over, a check that is switched off, or a self-check that was left out because the team was changed or you went on with the next role, is told with its reason. That is no finding.

## What is checked

| Check | It looks at |
|---|---|
| **Models** | The model and effort in the log of each session |
| **Rights** | Whether a session could do more than its role allows. Roles you gave full access are fine |
| **Reviews and self-checks** | The plan check, [review while building](Reviews.md#review-while-building) and the self-check |
| **Tools** | The [agreed versions](Other-computers.md#the-same-tools-everywhere), and whether new tools went into the folder for them |
| **Nothing lost** | Whether all commits are in their branch, and in the project after merging |
| **Clean branches** | Logs, throwaway files, and files over 20 MB without Git LFS |

It only watches and never changes your work. It finds the kinds of faults listed here, not every fault there can be.
