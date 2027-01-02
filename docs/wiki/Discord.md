Get a message when you are needed, and answer it from your phone.

## Connect

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications), open its **Bot** page and choose **Reset Token**.
2. Paste the token under **Settings → Discord** and press **Connect bot**.
3. Press **Add to a server**, then **Refresh channels**.
4. Choose the channel for **When you are needed**, and add yourself under **People**.
5. Press **Send test message**.

![The Discord settings with channels and what the channel shows](../images/discord.webp)

## Who may do what

| Right | Allows |
|---|---|
| **Tag when needed** | Nothing, but this person is mentioned |
| **May reply** | Answer questions, ask for changes, pause and continue |
| **May approve** | Also allow commands, approve plans and teams, accept and merge |

Deleting, choosing another team and merging changed hook scripts are only possible in Workstreams.

## What the channel shows

| Level | Everybody in the channel sees |
|---|---|
| **The reason, without commands and files** | What is asked and why. The first choice. |
| **Only the ID and what it is about** | For example *WEB-12 · Plan ready to approve* |
| **Everything** | Also commands, plans and files |

What is hidden has a button, such as **Show the command**. Only the person who presses it sees the content, and approves it there. What you type in the channel yourself stays visible to all.

## Commands

Reply to a message, or add an ID, for example `pause WEB-12`.

- **With May reply:** `status`, `pause`, `continue`, `answer`, `more`, `feedback`. `answer A` picks an option. When it is not clear what should follow your own words, say it: `answer fix: …`, `answer check: …` or `answer next: …`. With buttons, you are asked. Going on past a review needs **May approve**.
- **With May approve:** `approve`, `later` (approve now, start another time), `accept`, `merge`, `next`, `allow`, `refuse`

## Progress and daily report

- **Progress** posts when work is merged or a milestone is accepted. It can have its own channel, also per project.
- **Daily report** says what was finished, what it cost and where the time went, at a time you choose.
