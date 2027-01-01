## What sessions may do

Sessions run in DSH's sandbox, in their own copy of your project. For anything beyond that, DSH asks, and you see the request on the board.

**The sandbox ends where you use the result.** Building or running your merged project runs its code with your rights. Look at work you do not trust before you accept it.

### Your screen

Sessions are told not to take the focus, your mouse or your keyboard, and to test without a window where they can. If a check needs the focus, they ask you first.

Under **Settings → Windows of sessions** you click the monitor on which they may open windows. **Look again** reads your monitors anew, after you connected one. While the chosen monitor is not connected, there is no preference. A rule about windows in your project goes first. Other computers have their own choice on the **Machines** page, under **Windows open on**.

This is an instruction and not a lock, so a program can still come to the front.

### Full access

You can give a role full access to your PC, after a warning. Nothing limits such a role, and reviewers do not see what it changes outside the project. Plans with one always wait for you. Use it only where you must.

### Git hooks

Hooks in your project run with your rights when Workstreams merges or pushes. If the work changes a hook or a script it names, the merge stops and asks you first.

It does not follow what those scripts load in turn. If a hook runs `npm test`, it runs changed test code. Leave **Auto-accept results** off in such a project if you want to see the code first. New commits from your remote are taken in without this check, as with `git pull`.

### Updates

An update runs the code of the repository it comes from with your rights. Follow only branches and forks you trust.

## What leaves your computer

| To | What |
|---|---|
| **Your model providers** | What sessions read and write, and the excerpts of your notes, if you allowed them for the project |
| **Discord**, if connected | Messages, as much as you [allow](Discord.md#what-the-channel-shows) |
| **Your Git remotes**, if syncing is on | Your commits |
| **The Workstreams repository** | A check for updates every two minutes, unless you turn it off |
| **openrouter.ai** | A request for the public list of models, once a day: their prices, and which can hear |

## Where your data is

The board, usage totals and Discord settings are in `~/.dsh/workstreams`. The Discord token is in DSH's store for keys.

## Other computers

- Workstreams opens a port (47821) only while you add a computer or have one.
- The connection is encrypted, and every computer has its own key that you can withdraw.
- A computer gets the source code of the projects you allow, and nothing of the others. It cannot see your board.
- Your accounts and keys stay on the main computer.
- The main computer decides which prompts run on the others. Connect a computer only to one you trust.
- Roles with full access do not run there unless you allow it on that computer.
