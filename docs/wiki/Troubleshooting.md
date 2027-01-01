Open the card first. It says why it waits and what you can do.

## Nothing starts

| You see | What to do |
|---|---|
| **Queued** | All places are taken. Wait, or raise **Sessions at once** in the [settings](Settings.md#work). |
| **Waiting for quota** | Nothing. It goes on by itself. To go faster, lower a limit on [Quota](Quota.md#limits) or add a [fallback model](Models.md#fallback-models). |
| **No model can start work now** | Check your quota source, and under **Settings → Models** which providers are on. |
| **Nothing new starts: 3 are waiting for you** | Decide at least one of them. This is about automatic starts only. |
| **To do**, and it stays there | Press **Start**, or turn on [auto-start](Automation.md). |
| The planner does not begin | Decide about the excerpts under **Project memory**, once per project. |
| **Needs another model** | The provider of this step is off under **Settings → Models**, or its plugin is gone. Open the card and choose another model, or switch the provider on. |
| **No session can start in** a folder | Windows does not give you full control of the worktree folder. Run the line shown, or choose another folder. |

## Work stopped

- **The session ended without a clear result.** It is asked first, up to twice. Then you choose: continue, or start the step again.
- **An error from the provider.** You see its own words. After three in six hours the step stops. Continue it, or choose another model.
- **DSH was closed or crashed.** Start DSH again. Sessions go on where they were.
- **Workstreams stopped: the board could not be saved.** Usually the disk is full. Make room, then restart DSH.

## Merging

- **Conflict:** press **Resolve conflict**, or turn on **Auto-resolve conflicts**.
- **Not in sync with the remote:** open **Project settings → General**, fix what it says, then press **Sync now**.

## The PC is slow

Lower **Sessions at once**, or press **⏸ Pause all work** while you need it.

## Discord is silent

- Press **Send test message**. An error says what the bot may not do in the channel.
- To get buttons, you need **May reply** under **People**.

## Another computer gets no work

Open it on the page **Machines**. It says whether a tool is missing, the versions differ or an exception applies. After installing a tool by hand, press **Check again**.

## A part of the page fails

Press **Try again** in it. If it comes back, [open an issue](https://github.com/Hayaweh/dsh-workstreams/issues) with the text of the error.
