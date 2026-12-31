The page **Quota** shows what is left of each subscription, what it is worth, and how fast it may be used. It needs a [quota source](#quota-source).

The forecast says what will be left at the reset if you go on like this. Right after a reset it goes by your use in the week before, and the new week counts more every day.

![Two subscriptions with what is left, what one percent is worth, limits and pacing](../images/quota.webp)

## When quota runs out

Work waits as **Waiting for quota** and goes on by itself in the same session. It takes no place meanwhile, so other work can go ahead. You have nothing to do.

## Limits

- **Always keep free:** no new step starts below this. 5% at first.
- **Keep for reviews:** below this, only reviews and QA start, so that finished work does not wait for its check.

Running steps are never stopped for a limit.

## Pacing

| Mode | What it does |
|---|---|
| **Off** | Work starts as long as the limits allow it |
| **Continuous** | Spreads the quota evenly up to the reset. If more is left than an even pace needs, steps start right away. |
| **Budget** | An amount for each timeframe, for example per day. Fixed, or worked out from what is left. |

- **Target at the reset:** what should be left at the end.
- **Free use before the reset:** for the last hours, the rest may be used up.

## Share between projects

Turn on **Share between projects** to give each project a part, for example 70% and 30%. What one does not need goes to the others. A new project gets nothing until you give it a share.

## What still fits

For each role and model: what a step costs on average, and how many more you can afford.

![How many more steps of each role and model fit into what is left](../images/fits.webp)

## Quota source

Workstreams cannot read your subscriptions itself, because every provider reports them differently. It asks a small plugin, the quota source. None is included. Write one, or ask DSH to: [the format](https://github.com/Hayaweh/dsh-workstreams/blob/main/docs/INTERFACES.md#quota-source) has a short example. It works for a monthly budget too.

**Without one**, sessions start without a limit, and fallback models have nothing to go by. The rest works the same.
