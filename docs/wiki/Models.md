## Choose which models may be used

Under **Settings → Models**:

- **Providers:** Workstreams uses only those that are on.
- **Default planner** and **Default plan reviewer:** the model that plans, and the one that checks plans. You can choose others for a single plan.
- **Models without quota data:** off at first when you have a [quota source](Quota.md#quota-source), so that no work goes to a provider that bills per use.

Each role has its own model and effort. Set them under **Teams**, in a plan, or later for steps that have not started.

## Fallback models

Give a role models that take over when its own has no quota left. The first on the list that may start gets the step. The next session tries the role's own model first again.

A session that is cut off in the middle waits for its own model, because only that session knows what it did. Without fallback models, Workstreams never swaps your choice for another model.

## Which one is best?

See what each model really delivers for you under [Role statistics](Timeline-and-statistics.md#role-statistics).
