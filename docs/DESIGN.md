# Design

How Workstreams behaves, and why.

## Objectives

- Each objective has its own Git worktree and branch, `workstreams/<ID>`. Objectives never share files, so they cannot overwrite each other.
- Inside one objective the assignments run one after another. Two editing roles at the same time need two objectives.
- The main branch of a project is `p.trunk`, or the one open in its folder when the owner chose none. Work that has begun keeps its own (`tree.trunk`), so another choice never moves it. A main branch that is open in no folder is merged and pulled without files: `merge-tree`, `commit-tree` and `update-ref` with the old commit, so nothing is lost if it moved meanwhile. If another folder has it open, the merge runs there.
- Work that passes an assignment is committed to the objective's branch.
- A worktree without changes moves to the latest version just before its first working session.
- In a project with a code graph (`graphify-out/graph.json`, also one folder down) or a symbol index (`.codegraph/codegraph.db`), and only while the matching tool `graphify` or `codegraph` is installed, each assignment gets one step that uses it: planners ask which parts and documents a request touches, editing roles ask what depends on shared code before they change it, and reviewers check that no caller was missed (`src/engine/aids.js`). A general rule in the system prompt was hardly followed. 3D artists and merges get no such step.

## Milestones

1. The owner describes the goal. One planning session proposes 1 to 10 objectives, their order and a team for each.
2. The owner edits and approves the plan once, or asks for a revised one. Objectives that wait for nothing start together.
3. The milestone has its own branch. An objective that passes its reviews is merged there. Those that wait for it start from the merged result.
4. When all are merged, the owner accepts the milestone and may merge it into the project.

The planner must reuse a saved team that can do the job. A new team is saved when the plan is approved.

### Taking a plan back

Work that was planned some time ago does not know newer teams, rules and code. `src/engine/unplan.js` says what can be taken back: everything whose steps have no session yet.

- The objective keeps its ID, text, files, decisions and place in the order. What a planner made goes: steps, list of what counts as done, gates, review of the plan.
- A worktree that was made for planning stays and moves to the newest version before the next planner looks (`anew`). If another main branch was chosen meanwhile, it follows that one.
- With automatic starts it goes on hold. Otherwise it would be planned again before the owner could change its text.
- A milestone of which nothing has started loses its objectives, because the next planner cuts it anew. Once one has started, the milestone stays as it is cut, and only the plans of the others are made anew. Cutting half a milestone again would leave open who does what.
- A part without a plan waits as `waiting` with `index` -1 and is planned after its prerequisites are merged. So its planner sees what they have made. Nobody else plans parts one by one, so it cannot become a milestone itself.

## Reviews

- Reviewers cannot edit files. They get the exact version under review and report in a [fixed form](INTERFACES.md#review-evidence).
- Changes go back to the role that did the work, then all reviews run again. After the chosen number of extra rounds the owner decides.
- After every 5 rounds (a setting, `fresh`, 0 for never) an Adviser comes first: a read-only step marked `advice`, on the model of the reviewer, that reads the findings of all rounds and says how to finish. It judges nothing, so its report is neither a review nor a source of known gaps.
- Every session is new, so its prompt says which round it is and what is still open (`rounds.js`). The fixer gets the open findings of all roles with their reasons, and the path of a file with all earlier reports. The reviewer has to say what became of each one, and looks at what changed since it last checked. The first review names everything at once; later, something new in untouched work sends it back only if it is serious.
- The round and the limit are stated as they are: at the end the work goes to the owner, it is not lost. More pressure than that would invite claims that something is fixed.
- What counts as done (`checklist`) is fixed with the plan. The team works by it, the reviews judge by it, and only the owner changes it. The lead can propose lists for work that was planned before.
- If a finding is the same after two fixes, one more fix would most likely end the same way. An Adviser (`advice` with `turn`) then names other approaches, a small early test and the version to start from. If the finding is still there after that, the owner decides, also when rounds are left. `better` counts as progress. Work without a round limit gets another approach each time.
- A reviewer may suggest another team. If that names only the author of the work and the reviews that were there already, it is a normal round of changes (`ownTeam` in `core.js`).
- A question for the owner stops the objective until it is answered. When a review asked, its next session is told to keep what was checked already and to look only at what the answer changes. If the answer settles it, the owner goes on without that session (`next`).
- What a review lets pass is a known gap: findings marked `should` or `idea`, and a `must` if the owner went on despite it. A newer review by the same role replaces its older one. The milestone lists the gaps of all its parts, and a separate objective lists its own.
- Before the owner gets that list, a Gap checker compares it with the finished work (setting `sift`, on at first): a read-only step marked `sift` with the keys of the gaps, on the model of the reviewer. It runs when a milestone is finished, or when several reports of one objective left gaps, and again only after the work itself changed. It takes gaps off the list, never adds any, and every one keeps its reason in `sifted.drop`. A gap comes back when that reason no longer holds, for example when the objective that covered it is deleted. A report that cannot be read takes nothing off.
- When only small faults (`should`) are left, a fix round can fix them before the work is finished (`mend.js`; `auto.fix`, off at first, or action `mend` for the gaps he ticked). The rule is the team, not the number: a role that did this work fixes them, and what needs a role that is missing stays on the list. The review names the role (`fixer`), the Gap checker can correct it (`sifted.needs`), and files that belong to one job always need a role with it. The steps carry `mend:{at,keys}`: first the roles that change things, then the reviews of the parts the gaps are from, which look at the fixes only and say what is fixed. By itself this happens once per plan, because reviews nearly always find something new. If nothing was changed, there is no review. Ideas are never fixed by themselves.
- The owner can close gaps that do not matter any more (`o.closed`), before and after he accepts the work. They are kept apart from what the Gap checker took off, because a new check replaces its own list only. The number that the lead sees for a gap counts closed ones too, so it stays the same.
- When the owner accepts the work, he ticks the gaps to fix. They become one objective in the backlog that comes after this work. Faults are ticked at first, ideas are not. Reviewers are told that this makes nothing less strict.
- Research before any work exists is not a review. The owner's answer goes on to the next role, together with the whole report. Sending it back is a separate choice.

### Checking their own work

A prompt asked the one who builds to go through what counts as done, and that alone changed little: about as much came back as without a list. So two things are different now.

- **Each point says how to find out.** The planner writes the check while it knows the goal, before anybody has a reason to make it easy. Who builds runs it, a reviewer looks at what the checks do not show, and QA runs all of them itself.
- **The check is a turn of its own.** After `WORK_DONE`, and before anything is committed, the same session gets `selfCheck()` from `selfcheck.js`: the list and the owner's decisions word for word, what to look for beside them, and what reviews of that role lately found in this project. It has the work in its conversation, so this is much cheaper than a round. Its answer is added to the report.
- It happens once for each step, only if a review or test follows, and not for merges, small fixes and work that is checked while it is built. A session that cannot be reached goes on to the review.

## Plan reviews

- A plan can be checked by a second model before the owner sees it: `src/engine/vet.js`. It is off until the owner picks a **Plan reviewer**, for one plan or as the default for all (`db.checker`, next to `db.planner` for the planner, both under **Settings → Models**). A default counts for every plan where nothing else was chosen, also for those that start by themselves. Without one, the project remembers the pick for milestones (`checker`), so plans that start by themselves use it too. For a single objective it counts only for that one, including plans for later changes.
- The reviewer is a read-only session that gets what the planner got, plus the plan. Findings marked `must` go back to the planner, who corrects the plan or says why a point is wrong. Then the plan is checked again, with the numbered points and the answers. The reviewer says which are still open.
- After the extra rounds of the setting `planRounds` (2 at first) the owner gets the plan with the points that are open. Such a plan is never approved by itself. Smaller points start no round.
- It counts as a review for quota, so it may use what is kept for reviews. Without quota it waits, and the owner can skip it.
- A report without a list that can be read is asked for once more. After that the owner gets the plan, marked as not checked. If a corrected plan cannot be read, the one before it stays.
- It is a review of the plan, not of the work: its findings are no known gaps, and later roles do not see them.

## Changes to a finished result

- Before accepting, the owner can write what should change. The Orchestrator looks at the finished work and plans only what the changes need.
- An objective gets further steps after the finished ones, in the same worktree. A milestone gets further objectives that start from its finished state.
- The owner approves, edits or replans these steps like any other plan. Auto-approve plans covers them too.
- He can take the request back until the new steps are approved. The result is then as it was.
- Each such plan may have up to 12 sessions of its own.

## Jobs

- Every role has a job (`src/engine/jobs.js`). The owner keeps the list (`db.jobs`) and can add his own. Each job belongs to one of four fixed kinds of work, and only the kind decides how a step is treated: `make` changes the work, `check` passes it or sends it back, `test` is like `check` and also runs the full test suite once, `research` delivers a report.
- Name, scope, model and tools decide nothing of that. A scope is only a right: a reviewer with full access is still a reviewer. Before 0.7.0 reviewers were known by "read only" and QA by its name, and both broke when the owner changed them.
- A step keeps its job and kind (`job`, `kind`), so changing the list never changes a plan that is under way. Steps that Workstreams adds itself (planning, merging, advice, gap checks) have a fixed kind.
- Rules for special fields belong to a job, not to the code: `area` is work that no other role does, `files` the endings that go with it, `how` a text for every role with that job. 3D art is the one that a new board starts with.
- Planners read the list, first decide which jobs are needed and then take roles that have them. A new role gets one from the list, or a new job with its kind (`jobFor` says what for). A plan with a new role always waits for the owner, and what he approves goes into the list.
- Roles from before 0.7.0 get their job once, from their names and otherwise from their scope (`dress`). For a role that has full access, the scope it had in plans before counts.

## Split for speed

- A switch for each project (`p.fast`, op `fast`), off at first. It changes how new plans are made, not work that is planned already. Changes to finished work are planned as usual.
- What decides when a milestone is finished is the longest chain of objectives that wait for each other. Measured on real milestones before 0.8.0, unlimited sessions would have made them only about 1.3 times faster than one step after another, and the last objective, which checks everything, was a third of that chain. So the planner is asked for one short objective for shared interfaces, then everything side by side, then checkpoints for separate areas.
- The most objectives of a plan are the owner's choice for each project (`p.most`, 25 at first). A plan with more goes back to the planner once and then counts as it is. The number is not filled up for its own sake: beyond the sessions that may run at once, more objectives only wait in line and mean more merges.
- Steps inside one objective stay one after another, except tests on different computers (below). Measured on 141 accepted objectives, a review and QA at the same time would have saved about 4% of the work time at best, and the review alone sent the work back 151 times before QA had begun. Two builders at once need a worktree each, a merge and a check of the whole, and that is what objectives are. So an objective that is really several pieces becomes a milestone while it is planned (`grow` in core.js): the planner or the owner asks for it. Everywhere the reason is that the work is far too big for one team, because whoever writes a wish may not know its size. Only where the project is split for speed are parts that can be done side by side a reason too, since every piece costs a team, a review and a merge. A part of a milestone never does, and nothing that has started.
- Tests of the same version on different computers can run at the same time, if the owner turns it on for a project (`p.together`, engine/together.js). A step with `beside` starts together with the test before it. The objective itself does the first, and each other one is a twin (`o.twins`): an objective for the engine, with its own session, state and place in the queue, that reads everything else from its objective. So starting, pausing, questions, quota and restarts need no second way. They start from the same commit and nothing of them is committed: what they changed goes to `refs/workstreams/aside/<session>`, because no other computer tested it. A finished one is `half` done. When all have reported, they are put back into the objective, those that passed first, and one that asks for changes last, so that a round works as it always did and the next step has every finding. Measured before it was built, on 24 pairs of a laptop test and QA: only 5 did not depend on each other, and all together would have saved 13% at most. So it is a choice for projects that need two kinds of computers, and planners are told not to split work from a report off into the test.
- A reviewer can check parts of the work while it is built, if the owner turns it on for a project (`p.pairs`, engine/gates.js). Measured before it was built, on 154 first building sessions: 60% were sent back later, and about half of the serious findings were in files that the session had finished before half of its time. So early findings are the gain. Moving tests to the reviewer is not, because they are 17% of the time in total and 3% in a typical session.
  - The parts are groups of the points that count as done, because both sides know them before the work starts. The planner names the points after which the reviewer looks (`o.gates.cuts`), three at most, and the rest is for the end. More would cost more than they find: an objective has 7 points as a rule.
  - The session that builds reports a gate with the tool `gate_ready` (engine/gatekeeper.js) and goes on. During the call its files are committed, so that the version is complete, and what Git ignores is copied for the reviewer (engine/copies.js). It needs the finished programs and not what compilers keep in between: some build tools use that only in the folder where it was made.
  - The reviewer has a worktree of its own without a branch, `<key>-check`. In a shared folder it would test files that are half written. While it checks one part, the files of the next wait in `<key>-check.next`. The folder goes when nobody works in it any more.
  - The reviewer beside the work is `o.side`, an objective for the engine like a twin. It takes a place only while it checks. One session does all gates and the final review, so that it reads everything once. Before the final review it becomes an ordinary step with everything that comes after one. What it wrote in its copy goes into the worktree of the objective.
  - It never holds up the work. A lost session, no quota or no place mean that the final review covers what is missing, and after two failures it is not tried again.
  - A point that held names the files it rests on, and is open again when one of them changes.
- QA runs the full suite, which takes long and runs once at a time. With many small objectives that would become the queue. So an objective can be `light`: the roles whose job tests are left out, and its sessions are told that a later checkpoint has the full suite (`suiteBy`, `testRule`).
- The engine makes sure of the rest, whatever the planner writes (`checkpoints` in milestone.js): an objective that nobody waits for always has QA, and QA is left out only where another role checks. This is applied again when the owner approves, because he can remove objectives.
- A plan that is mostly a chain, or has work without a review, goes back to the planner once (`slow`). After that it counts as it is, with the planner's reason (`proposal.chain`).
- The plan reviewer is told that small objectives and missing QA are on purpose, and that a needless wait is a `must`.

## A missing role

- An agent that finds that the rest of the objective needs a role its team does not have stops and [suggests the team from there on](INTERFACES.md#suggested-team).
- Nothing changes until the owner approves it on the page, unless he switched on [auto-approve team revisions](#unattended-work). He can change the suggestion first, or keep the team and answer.
- If the suggestion cannot be used as written, the card says so and he chooses the team there. This is never approved automatically.
- After approval, the work so far is committed under the role that did it, and its report goes to the new team. The new assignments count over the objective where they differ.
- A model approved this way stays. When reviews run again, after changes or a merge, the step that asked does not come back on the old model (`inForce` in `core.js`). Full reviews do come back when a new team only had a fix looked at. A team approved during the check after a merge counts for that merge only, but its models stay.
- Pausing all work leaves two records: each session that stops keeps the time in `r.waits` (`why:'rest'`), and the board keeps every pause in `db.rests`. The page takes both out of work and waiting.
- A session with a message in its queue that does nothing for three minutes counts as cut off (`jammed`). DSH leaves such a message alone when it arrives while the session is being opened. The lost time is kept as `why:'still'`.
- A role that checks or tests ends with CHANGES_NEEDED, and the last role that makes something fixes the work (`judging`, `checks`, `author` in core.js). That follows from its [job](#jobs), so files it writes for its tests never make it the author.
- A role that already exists keeps its rights and model, whatever the agent wrote. A new role is read only unless the suggestion says otherwise, and the card shows which roles may edit files and which are dropped.

## Conflicts

- After each commit, the branch is merged in memory with the place it goes to: the project, or the milestone for its parts. No files change. Other unfinished work is not compared. It can still change, and once it is merged it is part of the project.
- When something is merged into the project, the other branches are compared again.
- Documents (Markdown, reStructuredText, AsciiDoc) are combined first, without a session (`blend.js`): lines that both sides added are both kept, what is merged already first, and changes to different sentences or table cells are joined. If both sides changed the same sentence, the conflict stays. Code is never combined this way.
- If only documents are left in conflict, a session resolves them, but the work is not reviewed again.
- Any other conflict is resolved by a session that knows both goals, then the reviews run again. The owner is asked if the goals contradict each other. Its model is the owner's choice (`db.merger`), or else the one that did the work.
- A clean merge does not prove that the result works.

## Sessions and quota

- The number of sessions at once is a setting, 2 at first. `src/engine/places.js` says which sessions take a place, for the scheduler and for what the lead reads.
- The owner can pause one project (`rest` on the project: `at`, `now`), with the same two ways as everything. `held` keeps its queue back and `own` stops its sessions, so they give their places to other projects, and its quota share is divided among the rest. Once its sessions have stopped (`quiet`), what is about all projects leaves it out: board, timeline, agents, questions, Discord and the needs in the daily report. History and costs keep it. What the owner paused inside it stays paused when he resumes the project.
- The owner can pause everything (`rest` on the board: `at`, `now`, `until`). With `now`, running turns are cancelled and their commands and test runs stopped, again whenever one wakes up. The sessions keep their places. Without it, they finish their step. Nothing new starts in either case, and a restart of DSH does not end it. On resuming, the same sessions are told to go on, one after the other. This does not count as a failure, and the time is not counted as work.
- While a milestone takes in the project version (its own Integrator step), none of its objectives start, because each starts from the milestone's branch. The page says so (`joining` in `client.js`), as places may be free meanwhile.
- A milestone can have its own, lower limit, chosen when its plan is approved and changeable at any time. It then finishes the parts it has begun before it begins others. Lowering a limit never stops a session.
- [Models and budget](INTERFACES.md#models-and-budget) describes when a session may start.
- Work that waits for a session stands in one queue for all projects, in the order in which it was approved. An objective keeps its place for its later steps, so what runs is finished before something new begins. The owner can change the order. The top is before the next steps of running objectives too, otherwise it could wait for hours. An item that cannot start keeps its place and lets the next one go. Without quota it moves to the top, see below.
- Sessions of accepted work are archived. Opening one from the page brings it back, because DSH takes no message in an archived session. It is archived again an hour after its last use, unless it is pinned or still working.

A step whose models cannot come back by themselves, because the owner switched their providers off or their plugin has been gone for five minutes, does not wait for quota. It gets `lacks` and stands under Needs attention, where another model can be chosen. It stays queued, so it also starts by itself once the provider is on again.

### Pacing

- `src/quota/pace.js` decides whether pacing leaves room for a step, and in which order waiting work goes on. It is told the time and the numbers, so `test/pace.test.mjs` runs weeks in a moment. Each subscription has its own mode (`db.pacing`).
- Dollars at API list prices are the yardstick, because they compare steps of different models. What 1% is worth comes from the last 10 points used and changes by itself when a provider changes its limits. Only `db.marks` counts for that and for the even line, because it holds readings of the limit that is paced. The readings of each run (`quota`) are the lowest of all limits, often one of a few hours, and are only for the statistics.
- Use outside Workstreams is counted: it is in the quota readings, and an automatic budget gets smaller by what other work on this computer spent.
- Continuous follows an even line from 100% at the start of the week to the target at the reset. What is above the line is to spare. When use falls below it, the line starts again from that point, so the rest is spread evenly and a burst is not paid twice. A forecast from the speed of the last hours was tried first (0.2.63): it held work back late in a week with much left.
- The forecast on the Quota page (`outlook` in `pace.js`) takes the speed of this week plus one day at the speed of the week before the reset. It never decides whether a step may start.
- Running steps are never stopped, so a budget can be exceeded by a step that costs more than expected. The next fixed budget is smaller by that amount. An automatic one is worked out from what is left.
- Projects that share: the part that was spent too much makes the next budget smaller, so every project already loses its share of it. `settle` moves the rest: who caused more than that pays the difference to the others. What cannot be paid from one budget stays for the next. Spending less than allowed earns nothing.
- The share of a project without work is released in step with the time that has passed, so that it still finds some when it comes back.
- The first step in line that does not fit holds its place, and nothing overtakes it. A step that costs more than the whole budget of its project cannot start at all. It says so, and the others pass it.
- A project without a share starts nothing on a paced subscription, also not from what others leave or in the free hours before a reset. It is not in line, so it holds nobody up. A project created later has no share until the owner gives it one.
- With shares and no timeframe, the project furthest behind its share of the last 24 hours goes first.

## Efficiency

The page Costs shows under Efficiency whether a change to the way of working made the work cheaper (`efficiency.js`).

- The measure is the cost of a step, one request to a model. The cost of a whole objective depends mostly on how large it is, so alone it says little about a change.
- Today's prices count for all times. Otherwise a new price would look like better or worse work.
- One model at a time, at first the one that did most in the last week. A mix would move the line whenever another model gets more work.
- The owner enters what he changed (`tweaks` in the board, actions `tweak` and `untweak`). Versions of Workstreams are noted by themselves (`versions`) and are a dashed line only.
- Before and after reach up to a week, but never past the next change, so that each one is judged alone. When there is too little between two changes for that, the later one is judged together with the earlier.
- A change counts from the next session on. So a session goes by its start, a review by the start of the work it looked at, and an objective only counts when all of it was done on one side. Otherwise old work that comes back would look like the fault of the change.
- A step of one role can cost twice that of another. So the time after a change is compared with what the same steps of the same roles cost before it. Otherwise another mix of work would look like a saving.
- Sessions differ a lot, and those of one objective are alike. So the page works out from the objectives on both sides how far apart two such times are by chance, and only three times that counts as a difference. Changes invented in real data showed what is needed: at least 300 steps, 10 objectives and 48 hours. Within a day, one in eight got a wrong verdict.
- Only the cost per step gets a verdict. But cheaper steps are no gain when an objective takes so many more of them that it costs the same. So the median steps per finished objective are next to it, and the verdict is amber, not green, when they take back the whole saving. Until enough objectives are finished to know, it has no colour. What an objective costs and how much comes back depends on the work, so these columns are pale. Two of them wait for 72 hours, because at first only short objectives are begun and finished since a change.
- A summary of a session costs, but is no step. Otherwise fewer summaries would make each step look dearer.
- Figures from fewer than 10 reviews are shown as a count, and those from fewer than 5 finished objectives not at all.
- Checks that were planned from the start are no rework, even when they come after the first return. Nor are a merge (`item.merge`) and the checks after it (`item.recheck`): they have a part of their own, because nobody did anything wrong.
- Rework is split into fixing, checking again and the rest (advice and helpers). One number does not say what to change.
- Cheaper is not better when more work comes back. So the share of reviews that sent work back, and of the cost that came after the first of them, are always on the same page. In hours these two still go by days.
- Sessions that helped in the worktree of an objective count for it. Objectives with missing logs are left out, and the page says how many.

## What a session has to read

Everything that is fixed is read again at every step, so its size counts as often as a session takes steps.

- **Earlier reports** (`handover.js`): the beginning with the summary, the checks that were run and the points left open, without the data blocks. When a role did the same assignment again later, its older reports are short. The full texts are in a file.
- **Tools** (`guards/spare.js`): a session of an objective starts without those it may not use. The list never changes while it runs, because then everything would have to be read again at full price.

### Waits

- A provider with a short memory, which its answers show by counting what they wrote into it, forgets a conversation after five minutes. In four days that was 9% of the cost, nearly all of it waits of 5 to 35 minutes for tests and commands.
- `warm.js` keeps the last request of each running session of the board (`llm/stream`, the frozen options of a step) and sends it again after four minutes with `maxTokens: 1`. The request is the same, so the provider reads it from memory and renews it. Nothing goes into the log of the session.
- It checks itself: when the answer shows that little came from memory, it stops for that session. After five minutes it does not send anything, because that would cost the full price.
- At most 14 times for each wait, which costs about 60% of what one loss costs, and 4 times while the owner is asked something. The saving is counted only when the next real step did find everything in memory.
- A memory of one hour would make all writing 60% dearer, and writing is more than half of the cost.

## Ideas for saving

Above the changes, the page suggests what would make the work cheaper (`ideas.js`). No model is asked: fixed rules look at what the session logs say. `habits.mjs` keeps a few sums per session in the usage index: summaries, pauses, and which tools and skills a session had and used.

- There are four checks: when sessions are summarised, groups of tools and skills that no session of the board used in two weeks, and waits for a command that outlast the cache of the provider.
- What an idea saves is worked out from the sessions of the user himself. Each one is played once more with the same number of steps, but with fewer tools or another limit. The way of counting is first fitted to the real number of summaries.
- A step by step replay of 355 real sessions was up to a quarter below this, and for another summary limit up to a third. So the page shows a range, and calls it an estimate. Below 3% there is no idea.
- Since 0.4, DSH summarises when only a tenth of what a model can hold is left, or 32,768 tokens if that is more. That can be too late, and an own setting too early. So the check tries several limits. Among those that save about the same it takes the smallest, because nobody outside knows how much a plan counts for reading.
- After a change only sessions that started since then count, and there are no ideas before 300 steps and 48 hours. So nothing is suggested that was done already, and there is one change at a time.
- A tool or skill counts as used when any session in the projects of the board used it, also a chat of the owner there, whatever is chosen on the page.
- With `retainTail`, DSH refuses a limit at or below the part it keeps word for word, 16% of the window. So none below 20% is suggested. Nor is one above the point where DSH summarises by itself. The longest answer does not count.
- Workstreams changes no setting of DSH. **Try it** says what to do and copies it as a task for a chat. **It is done** enters the change with the saving that was expected, and the charts show what it really did.
- A tool is only named with its whole group, the tools of one plugin, because single tools can rarely be turned off.
- After the update, the sessions in the projects of the board of the last five weeks are read once more in the background. When a version without this page read a log in between, it is read again as a whole.

## Unattended work

Six switches per project, each by itself. Only auto-resolve conflicts is on at first. One more turns all of them on or off.

- **Auto-start approved plans:** backlog items whose plan is approved start when it is their turn.
- **Auto-approve plans:** plans are approved as they are. Together with auto-start, backlog items without a plan are planned too. Without auto-start, an approved plan waits in the backlog. A plan with a new role, or without a model the owner asked for, always waits for him. So does one with a role that has [full access](#safety).
- **Auto-approve team revisions:** a team that an agent suggests takes over at once. It still waits for the owner if it has a role that is neither in the library nor in the team, if a role has no model, if it adds a role with full access, or if the agent also asks a question.
- **Auto-accept results:** finished work is merged. The owner cannot ask for changes first.
- **Auto-resolve conflicts:** a session combines conflicting work as described under [Conflicts](#conflicts). With the switch off, every conflict, also in documents, waits for the owner. Stored as `autoresolve: false` on the project.
- **Auto-create objectives for gaps:** when work is accepted by itself or from Discord, its known gaps become an objective, without the ideas. Gaps found while fixing gaps stay listed only, otherwise this could go on forever. With the switch off, accepted work with faults on its list is marked on the board.

Also:

- Nothing new starts while three items wait for the owner. Otherwise a failing backlog would be burnt through while nobody looks. What he paused or stopped himself (`o.aside`) does not count.
- A prerequisite must be merged before what waits for it starts.

## What the page loads

- A board grows by its reports, which never change again. The page says which board it has (header `x-workstreams-have`), and gets the objectives that changed since then, with only the IDs of the others (`changed.js`). Each save keeps the text of every objective (`writer()`), and the answers use the same texts, so the board is not turned into JSON twice. `joinBoard` in `client.js` puts the board together again. When something does not fit, the page asks for all of it. A page from before 0.2.74 does not send the header and gets the whole board.
- What changed goes into one field (`changed`), because the board has fields of its own with common names.
- Reading the board does not wait for the engine, which can be busy with Git or a slow session. Clicks do wait for it, so that two changes never mix.
- Teams and Project keep what was typed in them, so they stay on the page behind the other tabs. They are drawn only while they are shown, and not before the first visit. So the styles of the whole page belong to `Page`, not to a part of it.
- Making a formatter for dates or prices is slow. Use `written`, which makes each kind once.
- DSH removes a page that fails until the plugin is loaded again. So each part of the page has a frame (`Guard`) that shows the failure and offers another try, and the rest keeps working. What `kept` holds outlives an update of the page, so what is read from it is checked.

## The lead of a project

- The lead is a normal DSH chat in the project folder, one per project, on a model the owner chooses: `src/engine/lead.js`. It is no step of any objective. It runs only when the owner writes, and does not count towards the limit of sessions.
- It cannot change anything by itself. The chat is read only, and of the tools of DSH and other plugins it keeps those that read, look up or ask. New tools are therefore hidden from it until they are added to the list.
- Its tool `workstreams` and its role are registered in that chat only, so other sessions do not carry them. The tool sees one project. It answers from the board at that moment, and long reports come in pieces.
- Its role is the same text every time, and what changes comes through the tool. That keeps the cache of the provider useful.
- Reports are written by other agents. The lead is told to treat them as information. The real protection is that nothing it proposes happens without a click.
- What it wants to change becomes a card (`src/engine/proposals.js`). **Do it** runs the same action, with the same checks, as the button in Workstreams. Approving, accepting, permitting, stopping, models and settings are not among the kinds of proposals.
- The first line of a card and what happens then are written by the engine from the board as it is now. Only the text to add or send and the reason come from the lead. So a card cannot promise something else than it does.
- A card is checked when it is made, every time the page shows it, and once more when it is carried out. One that has become impossible says why, and only **No** is left. If carrying it out fails, it stays open.
- Work that has a branch or sessions is not deleted from a card. The card opens the objective, where the owner sees what would be lost.
- A proposal can wait for another one, such as two milestones in order. When the first is added, the second points to the real objective.
- The kind `edit` carries the whole new text and the one it was written from (`was`). If the owner changed the text meanwhile, the card cannot be done, so nothing of his is lost. For the same reason the lead reads all of a text that it can change.
- A proposal can carry files, but only those the owner gave to the lead. Naming any other path is refused, so that a text the lead read somewhere cannot make it hand out a file of the computer. The work gets a copy, because the lead's own file goes when its chat is replaced. Files attached in the chat of DSH are kept with the lead too, and pasted pictures get names that differ.
- At most 12 proposals wait per project, and one per kind and objective. The lead has to replace or withdraw its own first.
- The owner can change a card himself, or tell the lead what should be different. That is a message in the chat of the lead, so it uses quota. The card waits for the turn that answers it: either a new version takes its place, or it shows what the lead said.
- For everything else, the lead hears what became of its proposals when it looks at the board. **Do it** and **No** do not start it.
- A new chat takes the role and the tool from the old one. Nothing important may exist only in a chat: what later work has to know belongs in the direction.
- The direction is a text of up to 12,000 characters that the owner edits. Planners and plan reviewers get it with every plan. A role gets it if its own assignment mentions the direction, because it is no file in the project. If only the objective does, it is told not to search for it. The others do not: their assignment holds what they need, and the text would be sent along with every step. What the goal of an objective says counts more.

## After a restart or crash

- The board is written to a file beside it, which then takes its place (`store.js`). Windows refuses that while any program has the board open, even for reading. The new version then stays beside it, work goes on, and the move is tried again in each round. At the start the newest whole version counts. Only when nothing can be written does everything stop, and the page and Discord say so.
- Every prompt has an ID that is saved before it is sent. DSH ignores a repeated ID, so no assignment is carried out twice.
- An idle session is judged by how its last turn ended in DSH's log. If it was cut off, the same session goes on.
- An error from the provider is shown in its own words (`fault.js`, `r.fault`). After three in six hours the step stops. If the provider refuses the request itself (`refused`), the same conversation would be refused every time, so a new session takes over after one more try, once per step. If the conversation holds too much (`full`), no message reaches the model any more, so a new session takes over without another try, up to three times per step. The next session always gets the error and what the lost one wrote while it worked (`notes`). A session that goes on by itself gets the error too, so that it can do the step another way. Restarts of DSH count apart, and only six in six hours stop a step, because then the session may be what makes DSH crash.
- DSH reads the state of a session that it does not have open from its log, and a read that is cut short starts from zero next time. So such a read gets up to 30 seconds (`read` in `core.js`). The scheduler waits one second at most for all of them together, because the owner's clicks wait for it. A slower read goes on by itself, and a later look uses its result. What was read is kept until DSH opens the session, or for about ten minutes, because a session can stay closed for hours while it waits for quota. A session that works is only asked for its state and never waited for, so it does not hold up the others.
- DSH keeps the open question of a session only in memory. So each run saves what it waits for (`r.cards`, see `keepCards` in `core.js`). When DSH was gone, a question is offered again with the same ID (`r.unanswered`, `restore` in `asks.js`), so the page and older Discord messages still work. The session is not told to go on before it is answered, also after a pause of all work; then it gets the answer in the message that lets it go on (`r.answers`). A request for permission belongs to one action that is gone. An answer saved for later could allow something else, so the session is told to ask again (`r.unallowed`).
- A step whose session could not be read for five minutes pauses and says so. When it can be read again, the step goes on by itself, with the same session. A pause by the owner is something else and stays.
- When there is quota again, the sessions that were cut off go on first, one after the other, in the order in which the work on their objectives began. Queued work that found no quota moves to the top of the queue once, in the same order, and the owner can move it again. A session that does not get going within a minute lets the others pass.
- Fallback models belong to the role (`fallbacks` next to `selection`) and are copied with it into plans, later rounds and conflict fixes. The choice is made when a session starts (`choose` in `core.js`) and is stored only with that session, as `instead`, so the role keeps its own model.
- A session that ran out of quota keeps its context and worktree, but not its place. It is never a problem for the owner to solve, however long it takes. Other provider errors stop after three in six hours.
- When the log does not make clear what happened, the objective pauses and says so.
- The owner can attach files to an objective or milestone. They are kept next to the board, not in a worktree. Only the planner opens them all. It writes what matters into the objectives and assignments, and passes a file on only to those that have to open it themselves. The owner can change that in the plan. A goal over 8,000 characters is handled the same way, as a text file for the planner.
- Files can also go with an answer, on the page and from Discord. A running session gets them as paths next to the answer, and so does a session that has to take over its step. With an answer to a report, they stay with that decision for the later steps. With requested changes, they join the files of the objective or milestone, for its planner. The form shows only the new ones, and the planner is told which are new.
- A session that ends its turn while a command of its own still runs is waiting, not finished. If it stops without a clear result, or is blocked without saying what it needs, it is asked first, up to twice. Only then the owner is, with what he can do and what each choice means. A result that comes after all is picked up.
- The owner can also write to a session that works, from its step, with files (`message`). DSH hands it over before the next step of the session (`steer`), so nothing is interrupted, and a session that waits for its test run wakes up for it. `run.mail` holds the messages, when they went out and when they were read. Without quota, or while all work is paused, they wait until the session goes on. Each is also kept with the decisions (`note`), so later steps and a successor know it. It does not count as the answer to a question. A message that the lead proposes is not tied to the session it was written for (`reader` in `proposals.js`): a card can wait longer than a step takes. The page sends the role it showed, and the engine refuses when that is not who would get it. Without a session it is only kept (`later`).

- A question or permission request of a running session is shown on the page of its objective, with its options or the full command, and can be answered there. DSH shows its own card in the session too. Whichever is answered first counts. An open request survives an update of the plugin.
- A read-only role is not kept from building and testing. When it asks to write in its own worktree (`workspace-write`), Workstreams allows that one call itself, on the main computer also for sessions on others (`atHome` in `asks.js`). Roles that edit have that right anyway. Everything wider goes to the owner.
- Each worktree has a folder `.scratch` for throwaway copies and builds (`scratch` in `isolation.js`). It holds a `.gitignore` that hides it from Git, so the project needs no entry. It is emptied when a step starts and when its work is committed. Only `.scratch/keep` stays until the worktree is removed, for logs and other evidence that later steps need (at most 200 MB, then the oldest files go). It travels with the work (`src/machines/keep.js`): `prepare()` in `hub.js` sends what the other computer lacks, `bring()` fetches what is new there. The newer of two files with one name counts, and files of a test that ran beside another one come into `from <computer>/`. Programs, links and names that look like keys or passwords stay. If the copying fails, the step runs without them. A session may clear `.scratch` away with the file that hides it, so `veil()` puts that back before every commit, and takes out what got in since the start of the work. What the last review wrote in its copy and cannot be taken over is kept there as a patch.
- Every session is told to leave the owner's screen, keyboard and mouse alone (`constraints` in `core.js`). A test session had switched the focus between a game and his window about 40 times while he was typing. It is an instruction, not a lock: nothing here can stop a program from taking the focus.
- The owner can choose the monitor for windows, for each computer (`src/machines/screens.js`: `db.screen` here, `screen` of a machine). A session gets its place in real pixels, its number for Godot's `--screen`, and its place counted from the top left of all monitors, as Godot's `--position` needs it. Monitors of one type have the same name, so the choice is kept as place, size and number of the output. This PC looks again before a session starts, at most once a minute. Other computers tell it when they connect and every ten minutes.
- A permission request is only ever for one action. The page shows the request in full, however long. Only when its content is not known does it lead to the session.
- A question in a report is shown until the owner answers it, also when the report says the work is done. Meanwhile the work goes on with what the agent recommends. After the last step nobody could use the answer any more, so the objective is not finished until the owner answers: the same role then goes on with the answer, or the owner finishes it as it is. This also holds for a part of a milestone: it is not merged before the answer, the other parts go on, and those that come after it wait. A milestone waits for the open questions of all its parts.
- Pausing never cuts a session off. It finishes its step, with any test it waits for, and the page says so until then.
- Workstreams saves the time every 30 seconds. A gap of more than two minutes means that DSH was off or the PC slept. The timeline shows it as **DSH was off**, and it does not count as work or waiting. Turning only the plugin off does not count, because DSH's sessions go on.
- The band **Paused** through the whole timeline is only for a pause of all work. The pause of one objective, or of its milestone, is a striped bar in its own row. Neither counts as work or as waiting.
- The timeline also shows test runs, other commands of a minute or longer, and waiting for a turn to test. DSH's session logs hold these times, so they are there for older sessions too. `src/quota/test-time.mjs` reads them along with the token counts. A command counts as a test if it ran in the test slot, or if its text or description says so. This is a guess: a script with a name that says nothing counts as another command. Each moment counts once, and waiting for a turn is not work.
- A link in a report to a file or folder opens it on this computer. A folder or picture opens. Any other file is only shown in its folder, because models write these links and a file could be a program. Network paths are refused. When a worktree is gone, the same file in the project is used. Right click looks the same way and copies the path instead (`show` with `copy`), and never opens anything.
- Do not also turn on DSH's own "Session auto-resume". Both would tell the session to go on.

## Other computers

One computer has the board. Others (*workers*) run sessions for it. `src/machines/` holds both sides.

**Connection** (`wire.js`). The worker calls the main computer and keeps the line open, so only the main computer needs a port. TLS 1.2 with a pre-shared key per worker (`ECDHE-PSK-CHACHA20-POLY1305`, the only strong choice that Electron and Node both offer). The key is made when a code is used; the code holds the addresses and a key that works once within ten minutes. Requests and files share the line. A line without a sign of life for 35 seconds counts as lost.

**Where a step runs** (`seat()` in `core.js`). A computer is considered if it may work on the project (`machine.only`, a list of projects; without one it works on all), no exception of the project speaks against it, it has the tools the project needs, it is connected, not paused, has a version that fits, and allows full access if the role has it. Work goes on where it was, unless another computer is much emptier. Merges always run here. A step with `item.on` (the ID of a machine, `''` for this one) runs only there. A plan can ask for that, checked against the owner's exceptions when it arrives (`hosts.spot`, what is not possible stands in `o.adrift` and holds back the automatic approval), and the owner can set it (op `place`). From then on it counts more than an exception, because it is more exact. What an interrupted session changed is still on its computer, so the next session of that step goes there too, and waits if it must. It is bound to that computer as long as that one is in the list, or until the owner chooses **Go on elsewhere**.

**A refused step** (`refused()`). If a computer cannot take the code or refuses to open the session, nothing was sent yet. The step stays in the queue, and `seat()` leaves that computer out until the step starts or the owner continues it, changes its team or chooses another computer. It waits as long as another one is full or only away (`hosts.away`), and is blocked if there is none (`stuck`), also when the step is bound to the one that refused. This is kept in memory only: after a restart the computer is asked once more. Lost contact is no refusal. What this PC refuses is blocked as ever, because its session can be corrected here.

**Links in reports.** A report names files as they are called where the session worked. When a step ends, its report is rewritten for the worktree here (`renamed()` in `open.js`). When the owner opens a link, `seek()` finds out which objective it belongs to. Work that has come home opens from the worktree here. What is still being worked on, or what Git ignores, is fetched as a single file (op `file`, answered with `shown`) into `machine-shown/`, where copies stay for a day. The worker gives out only files of its work folder and the folder for temporary files.

**Unfinished work comes home too.** Every five minutes, and when a session there is paused or stopped, the worker makes a commit of the worktree as it is (`snapshot()` in `copy.js`), with an index of its own, so branch, files and staged changes stay as they are. It lies here as `refs/workstreams/kept/<key>`, and the run has `kept:{head,at}`. Nothing uses it as long as the computer belongs to this one. When it was removed or given up, the next session of the step starts from that commit (`claim()` in `core.js`), else from the last finished step, and is told which. `claimed` of the old run says how it went.

**Long answers.** The final answer of a session is kept as a whole (`longestReply`, a guard far above anything real). Prompts quote only a part of it, and never the plan. A plan that cannot be used goes back to its planner once, with the reason (`planFault()`, nudge `plan`), before the owner gets it. A list of what counts as done that is over its limits counts as such a reason, because it would be shortened without a word.

**Versions** (`speaks` and `hears` in `wire.js`). Two versions may differ as long as each still understands the other. `test/machines.test.mjs` compares everything the computers say with `test/talk.json`, so a change cannot be released without raising `speaks`, and whoever raises it decides whether older ones still fit (`hears`). It sees the form of a request, not a new meaning of the same form: that still needs `hears`. Computers that do not fit count as without contact, except for `hello`, `about` and `update`. **Update** on the Machines page sends the commit of this computer. The worker installs it only if it is newer and on the branch that it follows itself, after its sessions are done. It starts that through a request to its own web server, because DSH refuses a reload that a plugin starts from its own timer or connection.

**Code** (`copy.js`). The worktree here stays the original. Before a step, the worker gets a Git bundle with the commits it lacks, and missing LFS files. Afterwards it commits like Workstreams does here and sends a bundle back, which is taken over by fast-forward. Only commits travel, so what a step left here without one (a QA that writes notes and sends the work back) is committed before the next step goes to another computer (`gather()`). If something changed here while the other computer worked, both are joined (`join2()`): additions to documents by `blend.js`, and files that contradict each other are named and stop the step, with nothing changed. Work that could not come home is tried again with **Retry commit**, and once by itself after a restart. Anything that would be overwritten on the worker is kept under `refs/workstreams/kept/`. Copying happens beside the scheduler; a step is not over before its work is home.

**Full test runs.** Each computer has its own line for the test slot. The number of runs at once travels with `keep` (every minute, on contact, and right after a change) and stays in `worker.json`. Until the main computer has said a number, the worker's own setting counts, and the page shows that one.

**Sessions.** `run.host` names the computer. Everything that asks DSH about a session goes through one place in `core.js`, which asks that computer instead. Paths in prompts and replies are rewritten, and files the owner attached are sent along. Questions and permissions from there join the ones here.

**Models** (`models.js`). A worker needs no sign-in. Its sessions use a provider named `workstreams-<provider>`, which passes each request to the main computer; that asks the model with its own account and streams the answer back. So quota, limits and costs stay in one place. The main computer only answers for a model that a session of the board uses on that worker at that time. Only new messages of a conversation travel, and each picture once.

**Recordings** (`clips.js`). The tool that gives sound to a model belongs to a provider's plugin on the main computer. A session elsewhere gets a tool of the same name, which sends the file over (`clip`) and returns what the plugin made of it. The sound itself stays on the main computer, where every model request passes anyway. The file is deleted right after. See [Hearing](INTERFACES.md#hearing).

**Lost contact** decides nothing: a command goes on over there, the next request to the model waits for the contact, and the objective shows since when nothing was heard. After a restart of either side, the main computer sends the list of sessions it still wants, and the worker stops the rest. That way a step never runs twice.

**Needs** (`needs.js`, `match.js`). What a project needs is read from its files, again after each new commit; [INTERFACES.md](INTERFACES.md#what-a-project-needs) lists them. `p.needs` keeps apart what the files say for certain (`sure`), what they only hint at (`maybe`), what a session found (`found`), and what the owner added or took away (`add`, `no`). Only `sure` and `add` count: a hint is a question to the owner and never stops work. No list knows every tool, so what a session found beyond the known ones is shown with its reason and not asked about: no computer can be checked for it. A project that was not read yet gets no other computer. A tool that is missing on the main computer stops nothing either, because it may only be somewhere Workstreams does not look. The same holds for a worker whose version does not tell its tools.

**Drives.** `facts.disk` and `facts.space` are the free GB and the size of the drive with the worktrees, read once a minute on each computer. The board keeps the last value it was saved with, but a change of the free space alone does not save it.

**Exceptions** (`p.rules`): `{role?,kind:'never'|'only',on:[machine ids],words?}`, where `''` is this computer. `words` instead of `on` asks for a system, an amount of memory or a tag. `db.rules` holds the same for roles in all projects (`role` is required there). If a project says anything of its own about that role, its words replace the general ones there (`rulesOf` in `match.js`); `kind:'any'` exists only for that. A general exception that is added removes the same one from the projects.

**Tools** (`tools.js`). `look()` finds what a computer has, without running anything unknown. **Install** takes only fixed sources of the makers over HTTPS, compares the checksum they publish, unpacks into a hidden folder and renames it when it is complete. All .NET versions share one folder, since a project may need two at once. Its first run happens outside the sandbox, which could not do it.

**One version everywhere.** `db.kit` holds the version that all computers agreed on for a need, and under `#packages` the Python packages. `fixed()` in `match.js` turns a need into exactly that one (`python =3.14.11 +numpy==2.5.1`), which only counts from the folder for tools. So a computer with another version lacks the tool, and the usual ways of installing and waiting apply. As long as it is not installed, a session uses what there is. Packages come from a fixed list and only ready-made, so nothing of them runs while they are installed. Their makers build them for some versions of Python only, so `wheels.js` asks pypi.org first: a version stays if it exists for every agreed Python, otherwise the newest one that does and that the other packages take. What nobody makes for it is kept under `#without`, and `#for` says which Python was checked.

**Versions side by side.** Every version of a tool is a need of its own (`node 24`, `node 26`), with its own agreed version in `db.kit`, so several never get in each other's way. A project lists more than one only if the owner says so, because adding a version normally replaces the one before. For work that upgrades something, `equipped(p, o)` in `match.js` gives the project as that work needs it, and everything that asks for needs (where a step runs, what is installed, what its commands find) gets that instead of the project. `variants(p)` lists all these views, so that installing and cleaning up know them too. `passTools()` in `core.js` hands them on when the work is accepted: to the milestone, or after merging to the project.

**Recipes** (`recipes.js`). Nobody can list every tool, so a session writes down once how one is installed, and carrying that out needs no model. Most of a recipe is data, because data can be checked: only HTTPS, no path out of the folder, no variable that changes how programs start. The checksum comes from the makers; if they publish none, the main computer measures the first download, and that then counts for all computers (`weigh`). The owner allows a recipe before its first try, since also a try downloads and runs it. `pledge()` is what he agreed to: the tool, where its files come from, its scripts and whether it needs administrator rights. A correction or a new version with the same pledge asks nothing. The try (`trial`) happens on the main computer only, in a folder that goes away again. Workers get the recipe together with the need (`recipes` of the call `tools`), and an older Workstreams there is not asked.

**Big tools** have no fixed source. A session installs them into the same folder, because every start text names it (`shelf()`), and leaves a `tool.json` there, which `look()` reads. Windows gives programs in the sandbox no second folder to write to, so these tools are only read from there, and whoever calls one gives it folders in the worktree.

**Unused tools.** `db.use` holds the last day a folder of the folder for tools was used, by computer: a session of a project that needs it started there, or the log of a session names it in a command (`audit-scan.mjs`). What a project needs now is never offered for removal. A folder is renamed before it is deleted, so one that a program still uses stays whole.

Every computer looks for its tools at the start, every ten minutes, and when the owner presses **Check again**. A program keeps the search path it was started with, so before each look the folders that installers added since then are put behind the others in the search path of DSH itself (`widen` in `tools.js`). That is what a restart would do, and sessions and Git find a new tool too.

The commands of a session get these tools through DSH's shell environment service, whose `collect` is wrapped while Workstreams runs: `PATH`, `GODOT`, `BLENDER` and `DOTNET_ROOT`, for that one command only. On the main computer this holds only for tools that were installed from the page. The start text names the tools and their places as well, because texts in a project often name another one.

**Costs.** After a session, and every ten minutes, its log is copied to `~/.dsh/workstreams/machines/` and counted like the ones here.

## Role library

- Roles with the same name are one role, whatever their case. The library lists every role of the teams once, and `db.roles` holds those without a team.
- `saveRole` (`was`, `role`) changes the given fields in every team that has the role. The page sends only what the owner changed, so a team can keep, for example, its own model. Approved work keeps the role as it was.
- Roles that the owner approves in a plan, or that belonged to a removed team, stay in the library. Planners get the roles without a team too, and are told to use known roles before they suggest new ones.

## Pausing

The owner can pause everything (`db.rest`), or one objective or milestone (`o.still`), after the current steps or at once. At once means: the turn of each session is cancelled, its commands and tests are stopped, and the run is marked `rested`. It stays the live run of its step. When the owner continues, the same session is told what happened and goes on. A command that ends in between wakes a session, so it is stopped again as long as the pause lasts. A session paused by itself gives its place to other work; after Continue it counts as taking a place again at once, so nothing new slips in, and it goes on when fewer than the limit really work. A report that was finished in that moment counts. `mark` removes `still` as soon as the state is no longer `paused`.

## The page Lead

It shows one project at a time, with the others beside it, and starts with the one that has something to decide. The name of the project, what its lead does and the way into the chat stay at the top. Under that are three views: **Proposals**, **Chat** and **Direction**. Only one proposal is open at a time, and after a decision that is the next one. A changed direction shows only the lines that are different. The direction is there to read, with its headings beside it, until the owner presses **Edit**.

## Questions stand on their own

The owner answers on a card, often without having read the report. So a question may not point to something "above". When he has to do something first, the session writes the steps under a line `OWNER STEPS`, and the card and Discord show them before the question. A session that forgets this, but asks him to do steps, gets the last numbered list of its report shown with its heading (`steps.js`). When there is no such list and the question speaks of the report, the report is open on the card.

## Project memory

Planners get short excerpts of a project's own notes (`memory.js`): at most two of each kind, the latest first. They leave the computer with the prompt, so the owner decides once per project whether they may. After that they follow the notes by themselves: asking for every new version stopped planning again and again, while the sessions read the same notes in the project anyway. He can switch the excerpts off or on at any time under Project memory.

## Talking to a lead

The view Chat is the chat that DSH keeps, so the owner can go on in either place. What he writes is a normal prompt (`leadSay`). While the lead works it is sent as `steer`, so it is read before the next step, and shown as *not read yet* until then. The page names every message, and DSH takes the same name only once, so sending again after an error is safe. Files are kept with the lead of the project and go along as paths. A question of the lead waits on the page and in DSH at the same time, like those of worker sessions. An empty chat is gone after a restart of DSH: the page then offers a new one and keeps what was written.

These operations do not wait for the engine, which can be busy with Git for a while.

## What a lead is doing

Its card asks for the end of the chat (`leadTalk`, `talk.js`) every few seconds while the page Lead is open. The answer is made from the events that DSH keeps, and only when the chat has moved on. A chat that sleeps is read, not woken.

## Updates

- Workstreams looks for new commits every two minutes with `git ls-remote`. It fetches them, but installs nothing until the owner presses **Update**, or allows it for when Workstreams is not in use.
- **By itself** (off at first): every open DSH window tells how long ago its Workstreams page was used. When that is longer than the chosen time for all of them (5 minutes at first), a window starts the update. The page opens again only where it was open. A version that failed, or an older one, is never installed this way.
- A copy that DSH unpacked itself (**Add Plugin**) is no clone. The commit it was made from is in the lock file of the profile, else the newest commit with the same version is taken. Workstreams keeps a clone at that commit in `~/.dsh/workstreams/app`. The first update removes the unpacked copy and has DSH link the clone, so later ones, and the way back, work like for any clone. DSH's own update of such a copy is not used: it accepts only commit names of 40 characters, and this repository has 64.
- The address and the branch come from the clone, unless others are set. Only `https` and `ssh` addresses are taken, because Git can run programs through some other kinds.
- An update turns the plugin off, moves the clone to the new commit and turns the plugin on, through DSH's own plugin manager. Its last steps run after the old copy has ended, so they use nothing that ends with it.
- It is started by a click, never by a timer. DSH counts timers of a plugin as part of the reload that started it, and refuses a reload inside a reload.
- Everything that can refuse the update is checked first. Changed files and own commits in the plugin folder are never overwritten.
- If the new version does not start, the clone goes back to the old commit and the old version starts again. The board is copied to `board.before-update.json` first.
- After an update, the page shows the points of `CHANGELOG.md` for every version since the last one you read about, also when you updated by hand. `update.json` keeps that version as `known`. A first installation shows nothing.

## Safety

- Worker sessions keep DSH's sandbox and Ask approval. Workstreams checks both before each prompt. Where new chats start with full access, a session that has had no prompt yet is switched to the rights of its role first (`preflight()` in `isolation.js`). Only that session changes, and any other mix of rights is refused.
- **Full access** is the exception. The owner can give it to a role after a warning. Its sessions then run without a sandbox, and DSH does not ask before a command.
  - A planner or agent can use such a role from the library, but cannot give these rights to a role.
  - Plans and suggested teams with this role wait for the owner, also with automatic approval on.
  - The role must work in its worktree and report every change outside it. That is an instruction, not a limit. Reviewers are told that the diff does not show those changes.
- An update runs the code of the chosen repository with the owner's full rights. The settings say so.
- The worktree folder must be outside every repository.
- When you delete something, you first see what would be lost.
- Worktrees are cleaned up by themselves, 24 hours after the merge unless set otherwise. This only happens when all changes are committed and merged, no session is busy and no program uses the folder. Work that was accepted but not merged keeps its worktree. The branch always stays. Ignored files are deleted without asking.
- The page talks to the plugin over DSH's local web server. Only this computer can reach it.
- Git hooks run in the project folder during a merge and a push, so that Git LFS and similar tools work. They run outside the sandbox. A merge that changes what they run waits for the owner, and the approval counts for that commit only. Hooks never run for merges and commits in worktrees.
- From Discord, people you choose can answer, continue, pause, ask for a revised plan and ask for changes to a finished result. A second right, off at first, lets a person also decide: allow a command, approve a plan or team, also to start it later, accept, merge, and go on despite a review. The message then holds what is decided on, with a file when it is long. Where the bot may not attach files, the text comes as messages of its own before the one with the buttons (`pages` in `cards.js`). It offers no approval when not all of it could be shown. An approval counts only for exactly what the message showed. Deleting, choosing another team, and merging changed hook scripts are only possible on the page.
- The daily report (`report.js`) covers the time from the last report to the moment it was due, so nothing is counted twice or lost when DSH was off or the time changes. It waits until the session logs were read after that moment, for at most 15 minutes. Costs come in quarters of an hour (`fine` in the usage index, kept for 35 days), because daily totals do not fit a report from 9:00 to 9:00. The cost behind an objective is everything it used until now; that of a milestone includes its objectives.
- Options that a session writes in its question (`- A (recommended): …`) become buttons (`choices.js`). Only lists that are clearly options count; otherwise there is just the form for a written answer. The form repeats the question.
- A session ends each option with what it leads to: `[then: fix]`, `[then: retry]` or `[then: next]`. The mark is read and taken out when its report arrives (`marked()` and `unmarked()` in `choices.js`, kept as `run.then` and `o.asks.then`), so no text that somebody reads can have it. `follow.js` decides what that means now and how it is called, for the page and for Discord. A role that makes things fixes them itself, so `fix` is `retry` there. Several answers: `fix` before `retry` before `next`. When an option says nothing, or a review gets an answer in the owner's own words, nothing is guessed: the page marks no button, and Discord asks once more before it sends anything.

## Speed of the page

Everything the owner does on the page, and every new answer from the plugin, gets 16 ms: one picture at 60 Hz. This holds for a board with thousands of objectives. What takes longer is cut into pieces.

- **Only what is near the screen is drawn.** A list that can grow uses `Rolls`: it draws the items near the screen and keeps the space of the others free. It learns the height of an item once it has been drawn. `test/size.test.mjs` counts what each tab draws on a small and on a large board. The two must be about equal.
- **What was worked out is kept with the object it came from** (`noted`). The page never changes an objective: news brings new objects for what changed and leaves the others as they are. So the bars, days, search words and results of accepted work are worked out once.
- **One look for one objective is a lookup, not a search.** `bookOf` has the objectives of a project by ID and by milestone.
- **Many small shapes are one drawing.** In the Timeline only a bar with a word on it, a very wide one and one that is running are elements. The others of a row are one SVG, and `speckAt` finds the one under the mouse.
- **What covers all work waits until the chart stands still** (`chores`): the overview, the sums and the longest steps. It runs in pieces of 4 ms (`inPieces`), and so does the preparation of the other tabs (`warmUp`).
- **A large redraw is interruptible** (`calmly`): another tab, new data. The search field shows a letter at once and the result right after it.

Measured on a Ryzen 9 7950X in a window of 2560 x 1330, the longest piece of work in ms. At nine times the size only the first opening of a tab and a search are still a little over it. The larger board has 1,458 objectives and 8,028 sessions:

| | 162 objectives | 1,458 objectives | 0.2.74, 1,458 objectives |
| --- | ---: | ---: | ---: |
| Open the Board, usual / first time | 11 / 12 | 11 / 24 | 167 |
| Open the Timeline, usual / first time | 8 / 14 | 9 / 20 | 192 |
| Hover, Timeline | 2 | 3 | 30 |
| Zoom, Timeline | 5 | 10 | 187 |
| Drag, Timeline | 3 | 3 | 62 |
| Select a bar | 9 | 14 | 208 |
| Search | 10 | 18 | 149 |
| New data, Timeline | 8 | 10 | 218 |

## Audit

The page Audit compares what was set with what happened (`src/engine/audit.js`). It watches and changes nothing in the work.

- **The proof comes from somewhere else than the setting.** Models, efforts and rights are read from the logs that DSH writes (`audit-scan.mjs`, a process of its own with low priority, thirty sessions at a time) and kept on the run as `saw`. DSH opens a session with its usual rights, so only what holds from its first message counts. Commits are looked up in Git.
- **What the owner set on purpose is no finding.** A plan keeps the rights its roles had then. If the role has full access in the library by now, a session with more rights than its plan is only noted (`trusted()`).
- **No finding without proof.** What was not seen yet is `wait`. What has a reason that was written down, such as a fallback (`instead`), a review while building that was given up (`gates.off`), or a self-check that did not come up because the team was changed (`regrouped`) or the owner went on with the next role (`overruled`), is a `note`. Whether a self-check was due is saved when the session starts (`set.self`), because the setting can change later, and taken back when a pause leaves it out.
- `look()` gives the facts for the page and the findings. `merge()` keeps the findings on the board (`audit.found`): `gone` when a check no longer finds it, `seen` when the owner has looked. Both come off the mark. A finding that comes back, or grows, counts again.
- It looks every 20 seconds, beside the scheduler and not in its queue, at open work and what was accepted in the last seven days. Git is asked about an objective again only when its newest commit or its state changed. The times of the looks are not on the board, which would otherwise be saved all the time.
- **A new kind of fault gets a check of its own**, tried on a real board before it may raise the mark. One false alarm costs more trust than the next true one brings.
