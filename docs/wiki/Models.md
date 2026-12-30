## Choose which models may be used

Under **Settings → Models**:

- **Providers:** Workstreams uses only those that are on.
- **Default planner** and **Default plan reviewer:** the model that plans, and the one that checks plans. You can choose others for a single plan.
- **Models without quota data:** off at first when you have a [quota source](Quota.md#quota-source), so that no work goes to a provider that bills per use.

Each role has its own model and effort. Set them under **Teams**, in a plan, or later for steps that have not started.

## Fallback models

Give a role models that take over when its own has no quota left. The first on the list that may start gets the step. The next session tries the role's own model first again.

A session that is cut off in the middle waits for its own model, because only that session knows what it did. Without fallback models, Workstreams never swaps your choice for another model.

## Models that can hear

Some models can listen to a recording. Workstreams looks up which ones once a day in OpenRouter's public list. They also need a tool on your main computer that plays sound to them. DSH does not bring one, so it has to come from a plugin.

- **A step that has to listen** runs on a computer from which sound reaches the model. On [other computers](Other-computers.md), the clip is sent to your main computer, and the plugin there opens it. If that plugin cannot do this, the step runs on your main computer.
- **A model that cannot hear** checks sound by measuring: spectrogram, loudness, pitch, transitions. Its report lists what you should listen to.
- **A report says that no sound arrived?** Switch that model off under **Settings → Models → Models that can hear**. Some accounts do not get sound, even if the model could hear.

## Which one is best?

See what each model really delivers for you under [Role statistics](Timeline-and-statistics.md#role-statistics).
