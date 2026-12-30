## What you need

- **DSH Desktop** with at least one model provider connected
- **Windows 10 or 11.** macOS and Linux are untested.
- **Git**, and a project that is a Git repository with at least one commit

## Install

1. Clone the repository to a folder that can stay where it is:
   ```
   git clone https://github.com/Hayaweh/dsh-workstreams.git
   ```
2. In a DSH chat, write: *Install the local plugin bundle in `<that folder>`*.
3. Open **Workstreams** in the sidebar. A tour starts by itself the first time. You find it again under **Settings → Updates**.

DSH links to the folder, so do not move it afterwards.

## Know what limits it

Workstreams uses your subscriptions or paid keys. Without a [quota source](Quota.md#quota-source) it cannot tell how much is left, and nothing limits what it uses. Choose the providers it may use under **Settings → Models** before you start.

## Update

When there is a new version, an **Update** button appears at the top right. Press it and the new version runs within seconds. Running sessions go on, and a window lists what changed. If the new version does not start, the old one comes back and you see why.

Under **Settings → Updates** you can:

- let updates install themselves while you are not using Workstreams
- follow another branch or a fork
- turn the check off

Files you changed in the plugin folder are never overwritten. The update stops and tells you.

Added Workstreams with DSH's own button instead of a clone? The first update makes a clone in `~/.dsh/workstreams/app` and uses that from then on.

Versions before 0.2.33 have no Update button. Pull the repository once, then turn the plugin off and on in DSH.
