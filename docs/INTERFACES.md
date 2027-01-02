# Interfaces

Everything here is optional. Workstreams works without any of it.

| I want to | Use |
| --- | --- |
| Tell Workstreams how much quota is left | [Quota source](#quota-source) |
| Limit which models it uses, or keep quota for reviews | [Models and budget](#models-and-budget) |
| Move the worktrees or count shared folders | [config.json](#configjson) |
| Fill the backlog from another tool | [Backlog import](#backlog-import) |
| Stop sessions from using a tool | [Tool rules](#tool-rules) |
| Share the full test run between sessions | [Test slot](#test-slot) |

## Quota source

Workstreams asks one source how much is left of each subscription. It looks for these, in this order:

1. A DSH service named `workstreamsQuota` with `read()`.
2. A DSH tool named `plan_quota`, called with `{}`.
3. Nothing. Models then have no reading, see [without a quota source](#without-a-quota-source).

Both return the same object, or the same as a JSON string:

```json
{
  "providers": [
    {
      "provider": "anthropic",
      "label": "Claude",
      "active": true,
      "measuredMinutesAgo": 1,
      "windows": [
        { "window": "7d", "leftPct": 67, "resetsAt": "2027-01-04T14:00:00Z", "projectedLeftAtResetPct": 19 },
        { "window": "7d large", "leftPct": 40, "resetsAt": "2027-01-04T14:00:00Z", "models": ["large"] }
      ]
    }
  ]
}
```

| Field | Needed | Meaning |
| --- | --- | --- |
| `provider` | yes | The provider ID in DSH. |
| `label` | no | Name shown on the page. |
| `active` | no | `false`: no active plan, or nothing can use it now. Its models are never used, and the Quota page leaves it out. |
| `stale`, `error` | no | Anything truthy: the reading is not used. |
| `measuredMinutesAgo` | yes | Age of the reading. Older than 15 minutes is not used. The Quota page shows it, and asks your source again every 15 seconds while it is open, elsewhere every minute. So your source should keep its last answer and decide when to ask the provider. |
| `tools` | no | For a subscription that sessions use through tools instead of models: how the names of those tools begin, for example `["mcp__my-images__"]`. See [below](#subscriptions-for-tools). |
| `windows[].window` | yes | Name of the limit. Names that start with days, such as `7d`, take part in pacing. For a subscription for tools, `month` does too. |
| `windows[].leftPct` | yes | What is left, 0 to 100. |
| `windows[].resetsAt` | yes | When it refills, as an ISO date in the future. |
| `windows[].projectedLeftAtResetPct` | no | What will be left at the reset if use goes on like now. Can be negative. Shown from the second day of a week on, until Workstreams has measured the speed itself. |
| `windows[].models` | no | The limit covers only models whose ID contains one of these words. |

A model's quota is the lowest of all windows that cover it. A provider without valid windows cannot start work. `read()` is called often, so return a cached value.

A plugin that supplies it:

```js
export function apply(ctx){
  ctx.provide('workstreamsQuota', {
    async read(){
      return {providers: [{provider: 'my-provider', label: 'My plan', measuredMinutesAgo: 0, windows: [
        {window: '30d budget', leftPct: 80, resetsAt: '2027-01-31T00:00:00Z'}
      ]}]}
    }
  })
}
```

This also works for money. For a monthly budget, return the share that is left as `leftPct` and the first of the next month as `resetsAt`.

### Subscriptions for tools

A provider with `tools` that has no models in DSH is a subscription for tools, such as credits for pictures. `higgsfield` is known already and needs no `tools`. `resetsAt` may be left out for these; then there is no pacing.

- Before a session of Workstreams calls such a tool, `src/quota/paid.js` checks what is left above **Always keep free** and, with **Continuous**, above an even line to the reset. What calls since the last reading took is estimated from the last 20.
- Without room, or without a fresh reading, the call waits for the owner (`spend` in `src/engine/asks.js`). DSH's own request for permission is not used, because it refuses by itself in sessions with full access.
- Tools whose names say that they only look something up (`get_…`, `…_status`, `balance`) are free.
- For `higgsfield`, `known` in `src/quota/paid.js` lists what spends credits, and what always asks because it runs until it is stopped. A call that the owner allowed is in the `WeakSet` `globalThis[Symbol.for('dsh-workstreams.granted')]`, so that another plugin need not ask again. `pays` names the tools that could charge a payment method. They are refused in every session, before anything else is looked at. A new tool there counts as free unless its name has a verb such as `generate`.
- For `higgsfield`, commands of its program that generate something count as well. A script that starts the program is not recognised.

### Without a quota source

- Models without a reading start without a limit. Pacing and reserves do not apply to them.
- Once Workstreams has seen a source, models without a reading are left out from then on. Otherwise a source that starts late would let work begin on a provider that bills per use.
- **Settings → Models** changes both: switch on the providers that may be used, and choose whether models without quota data are offered.

## Models and budget

What decides whether a session may start now:

1. The provider is on under **Settings → Models**.
2. More is left than what is **always kept free** (Quota, 5% unless changed), plus 1% for each session already running on the same subscription. Both can be changed, down to 0. A subscription that keeps 0% free gets no extra for running sessions either.
3. Planning and building also leave alone what is **kept for reviews** (Quota); reviews and QA may use it, if that is more than what is always kept free. It can be set for a subscription and for a single model. The higher one counts.
4. If projects share (**Share between projects**), the project is on. One that is off starts nothing on paced subscriptions; subscriptions without pacing are open to all.
5. **Pacing** of the subscription (Quota, off at first) leaves room for the step:
   - **Continuous**: with this step and the running ones counted, no less is left than on an even line from 100% at the start of the week to the target at the reset.
   - **Budget**: the expected cost of the step still fits in the amount of this timeframe, and in the share of its project if projects share.

The cost of a step is the average of earlier steps of the same role, and what 1% is worth is measured from recent use. Both need DSH's session logs and a known price for the model. **What still fits** on the Quota page divides what is left above these limits by the average cost of up to 30 steps of the last two weeks, for each model and role with at least three.

If not, the objective waits and says why. It takes no place meanwhile: with automatic starts, the next backlog item whose first session can start goes ahead. At most five items per project wait like this before new starts stop.

A running session may use what is kept free too. If its model then runs out, the objective stays in progress as **Waiting for quota** and its place goes to other work. The same session goes on by itself once more than 5% is left again, or less if you keep less free, and a place is free, before anything new starts. If several wait, the one whose objective began first goes first. If the reading still shows quota although the provider refused, it tries again after 1, 5 and 20 minutes, then every 30, or at once when the reading rises by more than 5 points. Discord gets one message per wait: at once when the reading confirms it, otherwise after 15 minutes.

If you name a model for some of the work in a goal, the plan uses it for those roles. If it is not available, the plan waits for you, also with automatic approval.

A plan with a role that is not in your library is never approved automatically. It shows the suggested responsibilities and model, and you decide. Plans that only combine roles from the library are fine: those roles keep their responsibilities, rights and model.

Models can be changed after approval, for every step that has not started: tab **Teams** of a milestone, or **Team** of an objective. An objective that has not started can get another team there too.

A role can have **fallback models**, in order: under **Teams**, in a plan, or on the same tabs after approval. They count each time the role starts a session:

- If its own model may not start one by the four rules above, the first fallback model that may takes over. The next session of the role tries its own model first again.
- If none may, the objective waits for quota and starts with whichever is first on the list once one has some.
- If a reading is only missing, the role waits five minutes for it before it uses a fallback model.
- A session that was cut off in the middle waits for its own model, because only that session knows what it already did.

Without a fallback model, Workstreams never swaps a chosen model for another one. It never stops a running session because of quota.

`openai` and `codex-runtime` count as the same subscription. Change `same` in `src/quota/quota.js` if you have other routes like that.

The amounts on the Costs page are estimates from DSH's session logs. Prices come from DSH's own list, then from OpenRouter's public list. They are not your bill.

## config.json

Settings for one computer, in `~/.dsh/workstreams/config.json`. Read when the plugin starts.

```json
{ "worktrees": "D:\\Worktrees", "sharedFolders": ["agent-hub"], "listen": "100.64.0.1" }
```

- `worktrees`: the folder for new worktrees before one is chosen in Settings.
- `sharedFolders`: names of folders where another tool runs sessions for several projects. The Costs page then goes by the files a session used to find its project.
- `listen`: the IP address on which [other computers](DESIGN.md#other-computers) can connect, for example the one of Tailscale. Without it, all networks of this computer. Nothing listens before you add a computer.

## Backlog import

Write a list to `~/.dsh/workstreams/import.json`. Workstreams picks it up within seconds, moves the file away and writes `import-result.json`.

```json
[
  { "project": "WEB", "ref": "search", "goal": "Search the recipe pages", "milestone": true },
  { "project": "WEB", "ref": "filters", "goal": "Filter results by diet", "after": ["search"], "hold": true }
]
```

| Field | Meaning |
| --- | --- |
| `project` | Acronym of the project. |
| `ref` | Your own name for the entry, used by `after`. |
| `goal` | What should be true at the end, up to 4,000 characters. |
| `milestone` | `true` for a goal that is split into objectives. |
| `after` | Entries above it, or IDs on the board, that must be finished first. |
| `branch` | An existing branch to continue. |
| `hold` | `true`: does not start by itself. |

Up to 60 entries. The list is checked before anything is added. With automatic starts on, entries begin by themselves from the top.

An entry with `edit` instead of `ref`, such as `{"project": "WEB", "edit": "WEB-9", "goal": "…", "after": ["WEB-7"]}`, corrects an objective in the backlog that nobody planned yet. What the entry leaves out stays.

## Tool rules

DSH's sandbox limits files and commands. Tools of other plugins and MCP servers can reach further, for example into an editor that has another folder open. `src/guards/guard.js` holds rules that refuse such calls:

```js
({exec, tree, readOnly, worker}) => exec.name === 'mcp__my-editor__save' && readOnly
  ? 'This role is read-only.' : undefined
```

- `exec`: the call, with `name` and `arguments`.
- `tree`: the objective's worktree.
- `readOnly`: the session may not change files.
- `worker`: `false` for sessions that a worker started.

Return the reason to refuse, or nothing. The session sees the reason, so say what to do instead. `src/guards/godot.js` is a full example: it ties every session to the Godot editor that has its own worktree open.

From another plugin, use DSH's `tools/pre-execute` event in the same way.

## Test slot

Workstreams registers the tool `test_slot`, so that full test suites do not slow each other down. Every DSH session can use it.

In a team, only **QA** runs the full suite, once, on the finished work. With several testers it is the last one that is not bound to another computer, and the others test what can differ on theirs. In a fix round (`mend`) only that one may repeat it, and only if the fixes changed code that much depends on. If only text changed since `mend.base`, the testers are left out. Without QA, the last role does, if the change can break something elsewhere. In an objective marked `light` nobody does: a later checkpoint of the milestone has it. Everybody else runs only the tests for what they change. If one of them asks for the slot, the tool turns it away, unless it says in `why` that repairing or changing the suite itself is its assignment. Sessions outside a team are never turned away. A role counts as QA if its job is of the kind "tests".

- `run` with `command`, and optionally `description` and `workdir`: the command waits in line and starts by itself, as a background job of DSH's own shell tool, in the session's sandbox. The slot is free again as soon as the process has ended, with any result. DSH then tells the session, also when it has ended its turn. Each command is one place in line.
- `take` and `done`: for a run that cannot be one command. The slot also goes back when the turn ends, when the time is up, or when others wait and no command of the session has run for five minutes.
- `done` also takes a waiting command out of the line.

How many runs may go at once (1 at first) and the longest time for one (60 minutes at first) are set in Settings. Every other computer has its own number (`suites` of a machine, op `machineEdit`, which also takes `screen`: a monitor `{name,x,y,w,h}` or null, as op `settings` does for this PC; `machineScreens` looks for the monitors here again), set on the Machines page. It gets it with what the main computer still wants from it, keeps it while there is no contact, and it counts before its own setting there. A run over that time is stopped only when others wait. An objective whose session waits for its tests shows **Waiting to test** or **Testing**. After a restart of DSH the session is told to go on.

## The lead of a project

The chat in `lead.sid` of a project has the tool `workstreams`. All of its calls read:

- `overview`, `direction` and `quota`: without anything else.
- `objective`: `key`. Its goal, steps, sessions with their numbers, decisions and known gaps.
- `report`: `key`, and `session` for another one than the latest. `from` goes on with a long report.
- `search`: `text`, words that all occur in one goal, decision or report.
- `history`: `hours` back, 24 if left out.
- `gaps`: the known gaps of all finished work with their numbers. With `key` only that one, and what the review said about each. `from` goes on with a long list.
- `proposals`: what waits for the owner, and what he decided.

Its other tool, `workstreams_propose`, makes a card and changes nothing else. `kind` is `add`, `edit`, `unplan`, `direction`, `done`, `gaps`, `message`, `order`, `next`, `after`, `pause`, `resume`, `drop` or `withdraw`, and `why` is the reason. The description of the tool lists what each kind needs. `files` names files of `lead.files` by path or name, for `add`, `edit` and `message`; the card keeps copies as `{id, name, size}`. An `edit` with `files` alone works until the objective is accepted.

The action `leadModel` with `selection` moves the chat of the lead to another model or effort.

`discordChannels` takes `hush`, what the channel for what needs the owner shows: `details` (from the start) leaves out commands, plans and files, `all` leaves only the ID and the kind of request, `off` shows everything. The button `ws:show` answers with the full message, visible only to the person who pressed it.

The action `park` with `on` and `now` pauses one project; `rest` on the project is `{at, now}`.

On a project, `lead` is `{sid, selection, at}` and `direction` is `{text, at}`. `picks` holds, per session that asks, what the page shows with the question: `list` and `rest` (the options), `steps` (`title`, `text`: what the owner has to do first) and `look` (the question speaks of the report, so it is opened).

The action `memory` decides about the excerpts of a project: `use` is `true` or `false`, and `draft` is the text he saw. `reviewed` is missing until the first decision, made at `decided`. `approved` is what planners read, `''` for nothing; after the decision both follow `memory.draft`.

The action `trunk` sets the main branch of a project: `branch` is its name, or `null` for the one open in the folder. It is kept as `trunk` on the project, and on `tree` for work that has begun. `trunks` lists the choices (`{open,list}`).

The action `goal` changes `goal`, `milestone` and `files` of an objective in the backlog that has no plan yet.

`lacks` on an objective is the time since when no model of its next step can come back by itself (provider off or gone). Its state stays `queued`. The action `remodel` with another model, or the provider being back, removes it.

`lead.files` are the files the owner sent to it. `leadTalk` with `most` (up to 200) reads the last lines of the chat. `leadSay` with `text`, `files` and `n`, a name for the message, writes to it and answers `{sent:true}`, or `{gone:true}` if DSH no longer has the chat. `leadStop` ends its turn. The action `lead` with a `selection` starts a new chat, and `direction` with a `text` saves it, or deletes it if the text is empty.

`cards` are the proposals: `{n, kind, why, at, state, …}` with `state` `open`, `done`, `refused` or `withdrawn`. The page gets them worded by `shown()`. The action `card` with `n` and `yes` settles one. `goal`, `milestone` or `text` carry what the owner changed, and `note` why he turned it down. `wish` instead of `yes` sends the lead what should be different, and an empty one stops waiting for it.

## What a project needs

A need is a tool, with a version where the project says one: `godot 4.8 .net`, `dotnet 10`, `node 24`, `python 3.13`, `blender 5.2`, `git-lfs`, `go 1.24`, `cargo`, `cmake`. Or an amount of memory: `32 gb`, `8 gb graphics`. A version may be newer than the need where the tool allows it.

| Read from | Gives |
| --- | --- |
| `project.godot` (`config/features`), with C# projects beside it | Godot, with or without .NET |
| `global.json`, `TargetFramework` in `*.csproj` and `Directory.Build.props` | .NET |
| `.nvmrc`, `.node-version`, `engines.node` in `package.json` | Node |
| `.python-version`, `requires-python` in `pyproject.toml`, `requirements*.txt` | Python |
| `Cargo.toml`, `go.mod`, `CMakeLists.txt` | Rust, Go, CMake |
| `filter=lfs` in a `.gitattributes` | Git LFS |
| other Python scripts, `.blend` files, scripts that import `bpy` | a question to the owner |

Folders with samples, docs, add-ons and other people's code are left out.

**Check what it needs** starts one session that only reads. It ends with this list. A tool that Workstreams does not know keeps the name it has there, is shown under **Also needed** and stops nothing (`extras()` in `match.js`):

```needs
[{"need":"python 3.13","why":"The asset checks are Python scripts"}]
```

## The folder for tools

`tools` beside the worktrees, on every computer. Commands of a session find it in `WORKSTREAMS_TOOLS`.

- `kit` of the board: `{"blender": "5.3.1", "#packages": {"numpy": "2.5.1"}}`, by need. `#for` and `#without` belong to the packages: the Python they were checked for, and those that do not exist for it. The action `machineKit` without more agrees on all versions and installs them; with `{need, version}` it only sets one.
- A tool that Workstreams does not know describes itself in `<tools>/<name>/tool.json`: `{"name": "comfyui", "version": "0.50.0", "start": "start.cmd", "about": "one line"}`. Only `name` has to be there. `start` is a path inside the folder. The name can be used as a need, like a tag.
- `#latest` in `kit` holds the needs that follow the newest version (`machineKit{need, latest}`), and `#placed` the computers of tools that have a recipe but that no project names (`machinePlace{tool, id, off}`).
- `tools` of an objective or milestone: `[{need, label, why, latest, also}]`, what it needs instead of the version of its project, or with `also` beside it. Its objectives follow the milestone. `wanted` is the same while the plan waits for approval. The action `tools{id, drop}` takes one away, and `tools{id, list}` adds some; without `id` for the project.
- `machineVersion{need, version}` puts another version of a tool beside `need` for the projects that have it, and with `off: true` takes `need` off their lists.
- `use` of the board: `{from, on: {<computer>: {<folder>: time}}}`. The action `machineIdle{id, name, keep}` keeps a tool from `kit.idle` for another month, or without `keep` deletes it.
- `set.shelf` of a run: `{at, off: [{want, has}]}`, where tools belong on its computer, and which ones were not the agreed version.

A planner asks for another version at the top level of its reply, next to `tasks` or `objectives`: `"tools":[{"need":"godot 4.9 .net","latest":false,"also":false,"why":"…"}]`.

## Recipes for tools

How a tool that Workstreams does not know is installed. The action `recipes{items, selection}` starts one session that only reads for each project. It ends with this list; `checked()` in `src/machines/recipes.js` is the exact rule for every field, and `request()` there explains them to the session:

```recipes
[{"need":"ninja","tool":"ninja","name":"Ninja","about":"Small build system","version":"1.13.1",
  "latest":{"url":"https://…/releases","find":"\"v(\\d+\\.\\d+\\.\\d+)\""},
  "windows":{"files":[{"url":"https://…/v{version}/ninja-win.zip","sumAt":"https://…/v{version}"}],
    "start":"ninja.exe","check":{"run":["ninja.exe","--version"],"find":"(\\d+\\.\\d+\\.\\d+)"},"path":["."]}}]
```

- Each system (`windows`, `macos`, `linux`) has its own part. `script` is for what files alone cannot do; `admin` with `outside` for an installer that needs administrator rights. `{"need", "cannot": "why"}` says that there is no way.
- `making` of the board: the sessions at work, `[{id, project, sid, round, state, items}]`. `unmade`: `{<need>: {why, at}}`, where none came out.
- `~/.dsh/workstreams/recipes.json`: `{<tool>: {on, next, pledge}}`, the recipe in use and the one that waits (`state`: `ask`, `trying`, `failed`). The action `machineRecipe{tool, yes}` lets it run, or without `yes` puts it away.
- An installed one has `"made": true` in its `tool.json`, with `path` and `env` for the commands of sessions.

## Computer of a step

If other computers work on the project, a planner may add `places` to its reply, next to `tasks` and with one entry per role: `"places":["","Laptop",""]`. In the plan of a milestone it belongs into the objective. An empty entry means any computer, and that is the usual case. On the board it is `on` of the step (`places` of an objective in a proposal): the ID of the computer, `""` for the main one, missing for any.

A name that is unknown, or a computer that the owner keeps away from this role or project, is left out. The plan then says so and is not approved automatically. The owner changes the computer of a step that has not started with the action `place` (`index`, `role`, `on`, where `null` means any).

## Hearing

`src/engine/hearing.js` decides whether sound reaches a model. All three must be true:

- OpenRouter's list names audio as an input of the model. The names are kept in `db.hear`, read once a day.
- A tool on the main computer plays sound to a model: its name contains audio, video, sound or listen, and its description says "audio".
- The owner has not switched its sound off (`db.deaf`).

The owner's switches are in `src/engine/able.js`: `db.unused` holds exact models (`provider/model`), `db.blind` and `db.deaf` hold `provider/name` for a model in all its sizes. An entry of `db.deaf` without a provider is from before 0.12 and counts for all of them. Whether a model takes pictures comes from DSH (`inputModalities`).

A step listens if its role, mandate or task says so. With a model that can hear it runs on the main computer or on one from which sound reaches it (`hosts.sounds`), unless `on` names another one. While the list was never read, nothing changes.

**Sessions on other computers** (`src/machines/clips.js`). DSH turns every file except pictures into a line of text before a model gets it, so only the plugin of a provider can hand sound to its model, and only on the computer that asks the model. A plugin offers this with `away` on its tool:

```js
away: {
  files: ['mp4', 'webm'], // endings it opens
  most: 134217728,        // bytes
  // args: what the session asked for. data: the file. sessionId: the one its model requests carry.
  async open(args, {data, name, sessionId, provider, model}) {
    return [{type: 'text', text: '…'}, {type: 'image', data: '<base64>', mediaType: 'image/jpeg', name: 'frame.jpg'}]
  },
}
```

- Sessions of the board on other computers get a tool with the same name, description and parameters. Other chats there do not.
- The blocks become the result of the tool there. The next model request brings them back with the same `sessionId`.
- So the plugin keeps the sound, returns a code for it as text, and puts the sound back when it finds that code in a request of that session.

## Plan review

A plan reviewer ends its report with a `review` block that has only findings, and from the second round on the numbers of the earlier points that are still open:

````
```review
{"open":[1],"findings":[{"severity":"must","title":"The export exists already","where":"Objective C","detail":"…"}]}
```
````

The planner adds an answer to each point to its plan: `"answers":[{"point":1,"fixed":true,"note":"…"}]`. On an objective, `checker` is the model that checks and `vet` how far that is:

- `phase`: `check` (the reviewer is next or at work), `fix` (the planner is) or `done`.
- `done`: finished reviews. `by`: the model of the last one. `says`: the note of the plan. `wish`: what the owner wanted to be different in a revised plan.
- `points`: `title`, `where`, `detail`, `round`, `state` (`open`, `fixed` or `dropped`), and the answer of the planner in `note`, with `refused` if it disagrees. `hints`: smaller points of the last review.
- `skipped`, `unread` and `unclear`: the owner went on without the check, the report could not be read, the corrected plan could not be read.

Its sessions are runs with `vets`, and `asked` is how many points were open after it. The action `unvet` shows the plan without waiting. `plan`, `startDraft`, `replan` and `revise` take `checker`: a model, or `null` for none. Without it the default counts. The action `settings` takes `merger` (the model of every Integrator that starts by itself), `adviser` and `sifter` (the same for the Adviser and the Gap checker; the model of the team that they would have without it is their fallback), `planner` and `checker` as these defaults, and `null` removes one.

The planner of a single objective may reply `{"milestone":true,"why":"…"}`. It then gets the rules for a milestone in the same session. The objective gets `milestone` and `grown` (the reason, empty if the owner asked). The action `unplan` takes a plan back while none of its steps had a session; with `selection` and `checker`, the parts of a milestone under way that have not started are planned again. `replan` takes `milestone`, `true` or `false`, to plan it the other way before it starts, and `whole` marks one that the owner wants as one objective.

## Tests at the same time

A project with `together` (action `together{on}`) runs tests that follow each other at the same time, if it may use another computer. A step says so with `beside: true`: it starts together with the step before it. Both have the kind `test`. The action `beside{id,index,role,on}` changes it for a step that has not started.

- A planner gives `"together": true` beside `places`, for one objective or in each entry of `objectives`. It then holds for all testing roles that follow each other. In a suggested team, a step has `"together": true`.
- While they run, the objective does the first of them. Each other one is an entry in `twins: [{id, twin, index, state, note, live, runs, history}]`, with its own sessions only. `state` is `done` once it has reported.
- `settings{warm}` turns keeping waiting sessions ready on or off: `warm: false`. The answer of `efficiency` has `warm: {days, waits, missed, cost, saved}` in dollars; the sums are in `warm.json`.
- Before a review or test, the session that made the change gets one more message, and its answer is added to its report under `## Self-check`. Its `nudges` have an entry with `why: 'self'`; `said` and `held` keep its report meanwhile. The action `selfcheck{on}` turns it off for a project: `selfcheck: false`.
- In a project with `pairs` (action `pairs{on}`), a reviewer checks parts while they are built. A planner gives `"gates":[2,5]` beside `done`: the reviewer looks after these points. The action `gates{id,cuts}` changes them before the work starts. The objective keeps `gates: {cuts, list: [{n, at, commit, note, state, found, open}], held, copy, off}`, with the states `ready`, `joined`, `checking`, `passed`, `findings` and `unclear`. While the reviewer works beside the current step, it is `side`, in the form of a twin with `pair: true`. Its session has `copy: true`, the one that builds has `gates: true`, and a message from the reviewer in `mail` has `by`.
- Whoever counts or shows sessions reads an objective through `facing(o)` in `src/engine/together.js`: it puts the sessions of the twins into `runs`, and `live` is one that runs. `lives` holds all of them, if there are several.
- Such a run has `apart: true`, `where` (the name of the computer), `half: true` until all have reported, then `joint`, the same number for all that ran together. `aside: {head, files}` is what it changed in the project, kept as `refs/workstreams/aside/<session>`.
- The action `without{id,index,role}` leaves out one that has not reported.

## Audit

- The action `audit` answers with `{version, ran: {at, looked}, checks: [{id, name, help, open}], rows: [{project, objective, at, facts: [{check, state, text}]}]}`. `state` is `ok`, `note`, `wait` or `bad`.
- Findings are on the board in `audit.found`: `{id, check, project, objective, at, found, expected, happened, files, lost, sid, seen, gone}`. `lost` is `no`, `kept` or `maybe`, `gone` the time when the check no longer found it. The mark counts those without `seen` and `gone`.
- The action `auditSeen{ids,on}` marks findings as seen, or not with `on: false`.
- A run keeps `saw: {at, models, access}` from its log (`provider|model|effort`, and the names of the rights) and `set: {scope, self}`: what its role allowed when it started, and whether a self-check was due.

## What counts as done

An objective can have `checklist: {at, by, list}`: up to 15 points of up to 500 characters, written by the `planner`, the `lead` or the `owner`. A point can end with ` Check: ` and how to find out whether it holds; the page shows that on a line of its own. A milestone has none; its objectives have their own.

- The planner gives it as `done` in its JSON: at the top level for one objective, in each entry of `objectives` for a milestone. Until the plan of a milestone is approved it is `proposal.objectives[].done`.
- Action `checklist{id,list}` replaces it, an empty list removes it. It works for planned objectives that are not accepted, and holds from the next step on.
- The lead proposes lists with the kind `done` and `lists: [{key, done}]`, 1 to 20 objectives in one card. The owner can send changed `lists: [{id, done}]` with the action `card`; an entry without points is left out.

## Review evidence

Reviewers end their report with this block and then a last line with `WORK_DONE`, `CHANGES_NEEDED` or `BLOCKED`:

````
```review
{"commit":"1a2b3c4d5e6f",
 "tests":[{"name":"npm test","result":"pass","detail":"212 passed"}],
 "findings":[{"severity":"must","reason":"bug","title":"Search fails on an empty page","why":"The page is blank for new users","where":"search.js:42, list.js:9","detail":"…"}]}
```
````

- `result`: `pass`, `fail` or `skipped`. `severity`: `must`, `should` or `idea`.
- `reason`: `bug`, `requirement`, `plan` or `proof` (a missing test or document). Optional. The answer of `efficiency` counts those of the `must` findings of the last 7 days in `causes`.
- A `must` finding sends the work back, even if the last line says `WORK_DONE`.
- The page warns when the named commit is not the one the session had in front of it.
- A report without the block is still accepted.
- `why` is the reason behind a finding, and `where` names every place with the same fault. Both are optional.
- After a fix the reviewer gets the findings that are still open, with numbers (`earlier` of its run holds their keys, `<session>|<index>`). It lists the numbers that are fixed under `"fixed":[1,3]`. One that is not fixed comes again as a finding with `"earlier":2` and `"progress":"same"` or `"better"`. What the role that found it does not name again counts as fixed; what another role found stays open. Without numbers a finding is recognised by its title.
- Findings that do not send the work back are offered to the owner as known gaps when he accepts it.

## Checked gaps

The Gap checker gets the known gaps with numbers. Its report ends with this block and a last line with `WORK_DONE`. It names only what comes off the list:

````
```gaps
{"fixed":[{"gap":3,"why":"b.js:4 now closes the file"}],
 "same":[{"gap":7,"as":2}],
 "planned":[{"gap":9,"in":"AB-12"}]}
```
````

- `fixed` counts only with a reason, `planned` only with an unfinished objective of the project.
- Of gaps that are the same, the most important one stays.
- `needs` names the role for a gap that nobody in the team can fix, or `Owner`. Such a gap stays on the list.
- On the board: `sifted` of the objective is `{at,drop,needs,note}`, with `{fixed}`, `{same}` or `{in}` for each key in `drop`.

## Fix round

Each finding of a review can have `fixer`: the role that can fix it. A review of a fix round adds `"fixed":[1,3]` to its evidence block: the numbers of the listed points that are really fixed.

- `gaps` of a finished objective has `by` (a role of the team) or `needs` (a missing role) for each gap.
- Action `mend{gaps}` starts a fix round for the picked gaps while the work waits to be accepted. Those that need another role are left out.
- Action `closeGaps{gaps,why?}` takes the picked gaps of finished work off the list (`o.closed`: `{key:{at,why?}}`), and `reopenGaps{gaps}` puts them back. The lead proposes this with the kind `gaps` and `close: [{key, gaps: [numbers], why}]`; the action `card` can name the `gaps` that the owner left ticked.
- Action `unmend` drops the round before its first session has started.
- Its steps have `mend:{at,keys}`, the same for all of one round.

## Parsed review

On the board, the parsed block is `review` of the run, and `target` is the commit that was under review.

## Suggested team

A session that ends with `BLOCKED` because a role is missing puts this block before its last line:

````
```team
{"why":"Both models must be rebuilt, and nobody here may do that.",
 "steps":[{"role":"3D Artist","team":"3D Art","task":"Rebuild both models"},
          {"role":"Engineer","task":"Measure again"},
          {"role":"Reviewer"}]}
```
````

- `steps` lists every session still to come, in order. The role that asks leaves itself out if its part is finished.
- A role is looked up in the objective first, then in the team library. Without `task` it keeps the one it has. `model` (and `effort`) asks for another model, for example `"model":"gpt-6.3-astra"` for a step that has to hear something. A step that listens and has a model that can hear keeps it if the one named cannot (`mute` in the suggestion). The step then has no fallback models, and waits if that model has no quota. A role found in neither needs `mandate`, and may have `scope` and `job`.
- `job` of a new role is one from the owner's list. If none fits, `jobKind` (`makes`, `checks`, `tests` or `researches`) and `jobFor` (when to use it, one sentence) describe a new one, which joins the list when he approves. Without `job`, it follows from the name and the scope. A known role keeps the job it has.
- `"on":"Laptop"` binds a step to one computer, for work that can only be done there. A step keeps the computer it was bound to. If the name is unknown or the owner's exceptions speak against it, the step stays unbound and the reason is shown (`adrift`).
- A role without a model gets the one that kind of role used last. If there is none, the owner chooses it.
- Agents do not always keep to this form. Also read: simple YAML, a bare list of sessions, raw line breaks and Windows paths in texts, extra commas, and a `json` or `yaml` block that holds such a team. A role found in neither place, without `mandate`, gets its `task` as its responsibilities.
- A block that cannot be used is never dropped in silence: it cannot be read, lists no sessions, has a session without a role, says nothing about an unknown role, or needs more than 12 sessions. The card then says why, shows what the agent wrote, and lets the owner choose the team there.
- A suggestion that changes nothing is left out. The report then reaches the owner like any other.

The owner can also choose another team, or have the same step done again on another model, whenever a session stops: `decide` with `then:"team"` and `items`, or with `then:"retry"` and `selection`.

On the board, the suggestion is `team` of the run, and `asks.team` lists its roles. For one that cannot be used, `misfit` of both holds the reason.
