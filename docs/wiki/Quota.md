The page **Quota** shows what is left of each subscription, what it is worth, and how fast it may be used. It needs a [quota source](#quota-source).

The forecast says what will be left at the reset if you go on like this. Right after a reset it goes by your use in the week before, and the new week counts more every day.

A subscription without an active plan, or whose provider is off, is not shown. Its settings stay saved for when it comes back.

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

## Credits that tools use

Some subscriptions are not for models. Sessions spend them through tools, for example [Higgsfield](https://higgsfield.ai) for pictures, video and sound. If your quota source reports one, it gets a card of its own.

![Credits with what is left, what one use takes, the limit and pacing](../images/credits.webp)

- **Enough left:** sessions may use it without asking.
- **Below "Always keep free", or ahead of an even pace:** the call waits and you are asked, on the board and in Discord. Allow it once, or not. If you refuse, the session goes on without it and is told not to get it another way.
- **No fresh reading:** you are asked each time.
- **Renting a graphics card:** always asks, however much is left. This includes a tool that makes a picture and rents a card for it.
- **Real money:** tools that buy, subscribe, renew or lead to a checkout are always refused, in every session and for every MCP server. There is no setting for it, and nobody can approve it. What Higgsfield itself charges, such as its auto-refill, is set on its website.
- Looking up prices, results and what is left never asks.

**To use Higgsfield:** open **Plugins** in DeepSeek Harness, switch on **Connectors** under **Experimental plugins**, press **+** and **Add MCP server**. Name it `higgsfield`, in small letters, with the address `https://mcp.higgsfield.ai/mcp`, and choose **OAuth**. Then sign in on its page. No token is needed. It has over 200 tools. To keep them out of every request, add `toolLoading: on-demand` to its entry in the `cordis.patch.yml` of your DSH profile. Commands of the `higgsfield` program are counted too.

Use shortly after another counts before the next reading shows it, and a call that makes 12 pictures counts 12 times. Pacing is **Off** or **Continuous** here. Shares between projects do not count. On [another computer](Other-computers.md) your limits are not known, so sessions there ask each time unless that computer has a quota source too.

## Share between projects

Turn on **Share between projects** to give each project a part, for example 70% and 30%. What one does not need goes to the others. A new project gets nothing until you give it a share.

## What still fits

For each role and model: what a step costs on average, and how many more you can afford.

![How many more steps of each role and model fit into what is left](../images/fits.webp)

## Quota source

Workstreams cannot read your subscriptions itself, because every provider reports them differently. It asks a small plugin, the quota source. None is included. Write one, or ask DSH to: [the format](https://github.com/Hayaweh/dsh-workstreams/blob/main/docs/INTERFACES.md#quota-source) has a short example. It works for a monthly budget too.

**Without one**, sessions start without a limit, and fallback models have nothing to go by. The rest works the same.
