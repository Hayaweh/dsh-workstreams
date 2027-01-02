Every objective works in its own **worktree**: a second copy of your project with its own branch. So teams do not overwrite each other, and your folder changes only when you accept.

```text
C:\code\recipes                 your project folder
C:\Users\you\dsh-worktrees
├── WEB-3                       milestone, branch workstreams/WEB-3
├── WEB-5                       objective, branch workstreams/WEB-5
└── WEB-6                       objective, branch workstreams/WEB-6
```

## From start to merge

1. **Start.** The worktree starts from the latest commit of your project or its milestone. Edits you have not committed are not in it.
2. **Work.** When a role finishes, its changes are committed to the branch.
3. **Check.** After each commit, Workstreams tests whether the branch still merges.
4. **Merge.** Parts go into the branch of their milestone. When you accept, the result goes into the [main branch](#the-main-branch) of your project.
5. **Clean up.** A day later the worktree is removed. The branch stays.

Files that Git ignores, such as build output, are deleted with the worktree. One with uncommitted changes is kept.

## The main branch

New work starts from the main branch and goes back to it. Unless you choose one, that is the branch open in your project folder. If you switch branches there now and then, choose one under **Project settings → General → Main branch**:

- Your open files stay as they are when another branch is open. The result is merged without them.
- If the main branch is open in another folder of yours, that folder gets the files.
- Work that has begun still goes to the branch it came from. Only the main branch is synced, so push an older one yourself.

The excerpts for planners and the chat with the lead read your project folder as it is.

## Conflicts

- **In notes and documents,** additions from both sides are joined by themselves.
- **In code,** a session that knows both goals combines them, and the reviews run again. You choose its model under **Settings → Models → Integrator**.
- **If the goals contradict each other,** you are asked.

## Syncing

Is your branch on a remote such as GitHub? Then Workstreams pulls before new work starts, and pushes after a merge into your project. It never force-pushes, and `workstreams/` branches stay on your computer. Switch off **Sync by itself** under **Project settings → General** if you do not want that.
