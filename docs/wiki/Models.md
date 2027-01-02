## Choose which models may be used

Under **Settings → Models**:

- **Providers:** Workstreams uses only those that are on.
- **Default planner** and **Default plan reviewer:** the model that plans, and the one that checks plans. You can choose others for a single plan.
- **Integrator:** the model that combines work that changed the same lines. Without a choice it is the one that did the work.
- **Adviser** and **Gap checker:** the models of these sessions, which no plan names. Without a choice they are those of the reviewers.
- **Models without quota data:** off at first when you have a [quota source](Quota.md#quota-source), so that no work goes to a provider that bills per use.

- **What models may do:** what each model can do, and whether you want it ([more](#what-models-may-do)).

Each role has its own model and effort. Set them under **Teams**, in a plan, or later for steps that have not started.

## Fallback models

Give a role models that take over when its own has no quota left. The first on the list that may start gets the step. The next session tries the role's own model first again.

A session that is cut off in the middle waits for its own model, because only that session knows what it did. Without fallback models, Workstreams never swaps your choice for another model.

## What models may do

The table under **Settings → Models** lists the models of each provider that is on. The ones you use come first, **Show all** shows the rest. A dash means that the model cannot do it.

| Switch | When it is off |
|---|---|
| **Use it** | The model is not offered for new teams, plans and suggestions. Steps that have it keep it, and the table says how many do. |
| **Pictures** | Work that has to judge pictures is not moved to this model. Its sessions measure instead, and list what you should look at. |
| **Sound** | The same for listening ([more](#models-that-can-hear)). |

The switches count for one provider only. **Context** is how much a session can hold at once with this provider, which can be less than the model allows elsewhere.

## Models that can hear

Some models can listen to a recording. Workstreams looks up which ones once a day in OpenRouter's public list. They also need a tool on your main computer that plays sound to them. DSH does not bring one, so it has to come from a plugin.

- **A step that has to listen** runs on a computer from which sound reaches the model. On [other computers](Other-computers.md), the clip is sent to your main computer, and the plugin there opens it. If that plugin cannot do this, the step runs on your main computer.
- **A model that cannot hear** checks sound by measuring: spectrogram, loudness, pitch, transitions. Its report lists what you should listen to.
- **A report says that no sound arrived?** Switch off **Sound** for that model under **Settings → Models → What models may do**. Some accounts do not get sound, even if the model could hear.

## Which one is best?

See what each model really delivers for you under [Role statistics](Timeline-and-statistics.md#role-statistics).
