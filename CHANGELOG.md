# Changelog

What each version brings, newest first. Workstreams shows these points after an update, so they are written for the people who use it.

## 0.29.0 - 2027-01-02

### New

- **Picking an option also decides the next step.** Each option of a question now says what it leads to, such as "Engineer fixes it, then QA checks again". After you pick one, a single button does exactly that. The other ways are under **Something else**. Questions asked before this update do not say it yet.

### Better

- **No more guessing after a review.** When you answer in your own words, no button is marked as the right one, and each says plainly what it does: **Fix this**, **Check again** or **Next step**. Discord asks the same before it sends anything.
- **Several answers at once:** when they lead to different steps, a fix comes first.
- **Discord:** `answer A` picks an option.

## 0.28.5 - 2027-01-02

### Fixed

- **Audit no longer warns about a missing self-check when you went on without an answer.** When a session stops with a question and you go on with the next role, it is not asked to check its own work first. The page now says so as a note.

## 0.28.4 - 2027-01-02

### Fixed

- **Audit no longer warns about a missing self-check when the team was changed.** A session that stops and suggests another team is not asked to check its own work first. The page now says so as a note. Warnings like this go away by themselves.

## 0.28.3 - 2027-01-02

### Fixed

- **A message from the lead no longer gets stuck when a step ends.** Its card only worked for the session it was written for, and after that the button was just grey. Now it goes to whoever works on the objective, and the button says who that is. If nobody does, the next step gets it.
- **A card that cannot be used says why at its top.**

## 0.28.2 - 2027-01-02

### Better

- **Less work for DSH while the page is open.** After each change, the page used to make DSH go through the whole board a second time. With a board of 20 MB, its answer now takes about 4 ms instead of 80.
- **Faster contact between computers.** Long messages, such as a request with a long conversation, took far more memory and time than needed.

### Fixed

- **Fetching finished work from another computer holds nothing up.** When you pressed **Retry commit**, every other click could wait for up to 20 seconds, and a longer transfer had to be asked for again. Now the step goes on by itself as soon as the work is here, also after the contact was lost.
- **A change that is refused changes nothing.** Saving a goal with an attached file that is gone, or settings with one wrong value, could still change the rest until the next restart.

## 0.28.1 - 2027-01-02

### Fixed

- **Quota no longer shows subscriptions you cannot use.** One that has no active plan, or whose provider is off, kept an empty card because its limits and pacing were saved. Its card is gone now, and the lead no longer hears of it. Your settings stay saved and come back with it.

## 0.28.0 - 2027-01-02

### New

- **Why work comes back.** Reviewers name one reason for each finding: a bug, a missed requirement, an unclear plan, or a missing test or document. You see it on the finding. **Costs → Efficiency** counts the reasons of the last 7 days, so that you know what to improve.

### Fixed

- **A session could rent a graphics card on Higgsfield without asking you.** One tool that makes pictures and videos rents a card by itself when none is running, and counted like any other picture. It now asks each time, like the other tools that rent.

## 0.27.0 - 2027-01-02

### New

- **Several versions of a tool.** Press **+ version** beside a tool under **Machines → Tools** to have another one next to it. Each is pinned or follows the newest version on its own. Sessions use the first one and are told where the others are.
- **An upgrade no longer touches other work.** A milestone or objective can need another version than its project, for example the next Godot. Its plan shows that before you approve it. The rest of the project keeps its version until that work is accepted, and then goes on with the new one.
- **The lead can propose versions,** pinned or always the newest, for the whole project or for one milestone.

## 0.26.0 - 2027-01-02

### New

- **Make any tool installable.** Under **Machines → Tools** you now see every tool your projects need, also those that Workstreams did not know. Select some and press **Make the selected tools installable**: one session looks up how they are installed and writes that down as a recipe. That uses quota once. After that, every computer installs, checks and updates the tool without any.
- **You decide before anything runs.** You see where a tool comes from and the script it runs, if it needs one. Then it is tried in an empty folder, and only what works is used. When a try fails, the session corrects its recipe.
- **Pinned or latest:** choose for each tool whether it stays at one version or follows the newest one.

## 0.25.6 - 2027-01-02

### New

- **Settings → Models → Sessions that Workstreams adds:** choose the model and effort of the **Adviser** and the **Gap checker** as well. Together with the **Integrator**, these were the only sessions that got a model without telling you which.

### Fixed

- **Also needed** no longer lists Python packages that Workstreams installs with Python anyway.

## 0.25.5 - 2027-01-02

### New

- **Settings → Models → Integrator:** choose the model and effort for combining work that changed the same lines. Before, it was always the one of the role that built last, and nothing said so. That one now takes over when your choice has no quota left.

### Fixed

- **Check what … needs** now shows everything the session found. Before, tools that Workstreams does not know, such as an SDK or a compiler, were left out without a word. They stand under **Also needed** with the reason and stop nothing, because Workstreams cannot check or install them. Run the check once more for projects you checked before.

## 0.25.4 - 2027-01-02

### Fixed

- **Install the same everywhere** no longer chooses Python packages that do not exist for the agreed Python. It keeps the version you have if its makers offer it, and otherwise takes the newest one that fits, also to the other packages. This is checked again when you change the Python version, and boards with such a combination are put right by themselves.
- If packages are missing, the page says that Python itself is there, which package does not fit and what to do. **Find versions that fit** chooses others.
- Under **Tools** you can type a short Python version, such as 3.13, for the newest one of that line.

## 0.25.3 - 2027-01-02

### Fixed

- **Plan the rest again** is there for every milestone with objectives that have not started. It was missing once an Integrator had merged two of its objectives. The lead can propose it there too.

## 0.25.2 - 2027-01-02

### Fixed

- **Audit** no longer warns about roles you gave full access on purpose. Folders that a testing role makes for its results no longer count as tools in the wrong place either. Warnings like these go away by themselves.

## 0.25.1 - 2027-01-02

### Fixed

- The page Machines could not be shown while a tool had failed to install. It shows again, with the reason and a button to try again.

## 0.25.0 - 2027-01-01

### New

- **Close known gaps that do not matter any more.** In finished work, tick them and press **Close**. They come off the list and nothing is made for them. Under **Taken off the list** you can put each one back.
- **The lead can clean up for you.** Ask it to go through the known gaps. It reads those of all finished work, compares them with the project as it is now, and proposes one card with a reason for each gap. Untick what should stay, then press **Close**.

### Fixed

- Your main computer now notices a new tool in the folder `tools` within ten minutes, as the other computers do. Before, it took a restart or **Check again**.

## 0.24.0 - 2027-01-01

### New

- **Exceptions for a role in every project.** The page Machines has a section **Roles**. Say once that a role runs only on one computer, or never on it, and it holds in all projects, new ones too. Only roles with an exception are listed.
- **A project can still differ.** Its own exception for the same role goes before, and is marked **overrides** in both places. **On any computer** lifts the general one in that project.
- If several projects already say the same about a role, one button makes it a single exception for all of them.

## 0.23.0 - 2027-01-01

### New

- **Free the space of tools nobody uses.** When no session used a tool in the folder `tools` for a month, and no project needs it, the page Machines tells you its size and when it was last used. **Remove** deletes it, **Keep** asks again in a month. Nothing is removed by itself. Workstreams starts to watch with this version, so the first ones can appear in a month.

## 0.22.0 - 2027-01-01

### New

- **The same tools in the same version on every computer.** The page Machines has a new section **Tools**. It shows each tool your projects need, the version all computers agreed on, and where it differs. **Install the same everywhere** puts that version in the folder `tools` beside the worktrees, also where another one is installed already. Sessions then use the one from there.
- **Python brings its packages along.** What your scripts import, such as NumPy or Pillow, is installed in the version you use now.
- **One place for big tools too.** Sessions that plan or install something, for example ComfyUI with its models, are told that it belongs in that folder, under the name of the tool and not of an objective. All later sessions learn that it is there, and the page lists it.
- **The Audit page checks it:** it tells you when a session used another version than agreed, or installed something elsewhere.

## 0.21.0 - 2027-01-01

### New

- **The Audit page checks Workstreams itself.** It compares what you set with what really happened: models and efforts, rights, reviews and self-checks, whether all work is still there, and whether branches are clean. It takes the models and rights from the logs of the sessions, looks by itself and uses no quota.
- **An amber mark on the tab calls you** when something did not go as set. The page then says what was expected, what happened and whether anything is missing. **Seen** takes the mark away, **Copy report** gives you the text to pass on.
- **For every objective you can see how it went**, for example how often it was checked while it was built.

## 0.20.1 - 2027-01-01

### Fixed

- **What a reviewer writes while it checks beside the work is no longer lost.** Its files could not be taken over when a session had cleared its scratch folder before. If they ever cannot be taken over, they are now kept as a patch, and the next step is told where.
- **Logs of sessions stay out of your project.** After a session cleared its scratch folder, its logs could become part of the work. They are hidden again, and those that got in leave it with the next step.

## 0.20.0 - 2027-01-01

### New

- **Take a plan back before its work starts.** Press **Take plan back** on an objective or milestone that is planned, approved or in the queue. It goes back to the backlog with its ID, text and files, where you can edit it and request a new plan. You no longer have to delete it and write it again.
- **Plan the rest of a milestone again.** In a milestone under way, the objectives that have not started can get new plans with one button. Each is planned when it is its turn, from the code as it is then and your teams as they are now. What they should do and their order stay. You can also take back a single one to change its text.
- **The lead can propose both**, and you decide on its card.

## 0.19.0 - 2027-01-01

### New

- **A main branch for each project.** Under **Project settings → General** you choose the branch that new work starts from and goes back to. It works also while another branch is open in your project folder, and your open files stay as they are. Without a choice it is the open branch, as before.
- **Edit what is in the backlog.** Until you request a plan, the text, the files and the kind of an objective or milestone can be changed: open it and press **Edit**. The lead can propose such a change too, and its card shows what would be different.
- **The lead passes your files on.** Files and pictures you give it in the chat can go along with new work, with work that is not finished yet, or with a message to a session. The card lists them before you press **Do it**.

### Fixed

- **The answers to a question stand below each other in wide windows too.** They were in two columns, and the note that you can choose more than one pushed them out of line.
- **Settings have more room in a wide window.** They were squeezed into the left half.

## 0.18.1 - 2027-01-01

### Better

- **Clearer choices when a review asks you something.** If your answer means that all is well, choose **Answer & go on** and nobody reviews again. With **Answer & back to** the reviewer looks only at what your answer changes, not at everything once more.
- **The project memory updates itself.** You decide once per project whether planners may read excerpts of your notes. After that they follow your notes, and planning does not stop for it again. You can still switch them off.
- **A missing model is shown.** When the provider of a step is switched off or gone, its card moves to **Needs attention** and says **Needs another model**, with a place to choose one. Before, it only said that it waits.
- **Your decisions reach the notes.** When a session checks its own work, it also makes sure that what you decided is written down where the project keeps its decisions.

### Fixed

- Fixing small faults at the end no longer waits for a model whose provider you have switched off. It uses the model of another step of that round.

## 0.18.0 - 2027-01-01

### New

- **Waiting no longer costs a whole conversation.** Claude forgets a conversation after 5 minutes, and a session that waited longer for a test paid for everything again. Workstreams now renews it with a tiny request every 4 minutes, for up to an hour. **Costs → Efficiency** shows what that cost and saved, and you can turn it off under **Settings → Work**.

## 0.17.0 - 2027-01-01

### New

- **Sessions check their own work before a review.** They go through what counts as done once more, run the checks, and look for what their change could break. What they find is fixed at once instead of in another round. You can turn it off for each project under **Project settings → How work runs**.
- **Every point of what counts as done says how to check it**, such as a test to run or a figure to measure. Planners write this for new plans, and you can change it.

### Better

- **Fixes look further.** A session that fixes a finding also checks who uses what it changed, and reviews name the mistake behind a finding and not only one example.
- **Less to read, lower cost.** Sessions search before they read, open only the part they need, and send long output to a file.
- Reviewers no longer repeat checks whose result they can see. They use the time for what those checks do not show. QA still runs all of them.

## 0.16.4 - 2027-01-01

### Fixed

- **Better advice on when to summarise.** Since version 0.4, DeepSeek Harness summarises long sessions later than before. The idea under **Costs → Efficiency** now uses the new limit, so it can also suggest larger ones.

## 0.16.3 - 2027-01-01

### Better

- **Shorter and clearer handovers.** A session now gets the summary of each earlier report, the checks that were run and the points that were left open. Before, long reports lost their beginning, and raw data took the room. The full texts are in a file it can search.
- **Fewer tools to read.** New sessions no longer get DSH's tools for starting helpers, schedules, goals, plugins and other worktrees, which they may not use anyway. Roles with full access keep them.
- What a session hears about work that is already finished starts with the summary too, and no longer in the middle of a sentence.

## 0.16.2 - 2027-01-01

### Better

- **See what rework is made of.** **Costs → Efficiency** now splits it into fixing, checking again and other, also for objectives you finished before.
- Merging other work in and checking the result has its own colour and no longer counts as rework. So your share of rework can drop a little.

## 0.16.1 - 2027-01-01

### Fixed

- Workstreams knows which of Higgsfield's tools spend credits. Before, it went by their names, so working with its projects and folders could ask you too.
- **Nothing can use your payment method.** Tools that buy, subscribe, renew or lead to a checkout are refused in every session, for every MCP server. Nobody can approve them.
- Renting a graphics card there always asks you.
- A call that makes several results counts as that many.
- A Higgsfield server whose name has capitals is recognised too. The wiki says how to sign in.

## 0.16.0 - 2027-01-01

### New

- **Credits that tools use, such as Higgsfield for pictures, video and sound.** Quota shows what is left of them. Sessions may use them while there is enough, and if you like, only at an even pace until the reset. Otherwise the call waits, and you are asked on the board and in Discord. Your quota source has to report them.

## 0.15.0 - 2026-12-31

### New

- **Activity takes the place of Agents and History.** At the top is what works now and what waits. Below it is what was done, by objective and by session: next to each other on a wide page, otherwise with a switch.

### Better

- The search on that page finds roles and models in both lists.
- A session also shows its model on a page of medium width.
- Work that runs now is listed once, at the top, and no longer a second time under today.

## 0.14.6 - 2026-12-31

### Better

- **Every second row on the Agents and History pages is shaded,** so that a line is easier to follow.

### Fixed

- **The columns on the Agents page line up again** when some sessions ran on another computer.
- The filters on the Agents and History pages are next to each other again, instead of one on each line.

## 0.14.5 - 2026-12-31

### Better

- **The quota forecast no longer waits a day after a reset.** Until the new week says enough, it goes by your use in the week before.

## 0.14.4 - 2026-12-31

### Better

- **All steps of an objective are in view.** Finished steps were hidden under "Earlier steps" as soon as there were five of them. Now this happens only with more than 100.

## 0.14.3 - 2026-12-31

### Fixed

- **Words in the lead chat no longer sit a pixel higher than the rest of their line.** This could happen beside animated pictures.

## 0.14.2 - 2026-12-31

### Fixed

- **Sessions that run side by side are all shown.** Tests on two computers, or a reviewer who checks while the engineer builds, had one line together under **Live sessions**, and counted as one. Each now has its own line with its own role, computer and state, also on the **Agents** page. The numbers beside your projects and in the daily report count them too.

## 0.14.1 - 2026-12-31

### Fixed

- **Buttons and tabs no longer lie on top of each other.** In 0.14.0 this happened on the page of an objective.

## 0.14.0 - 2026-12-31

### New

- **Choose the monitor for windows.** Under **Settings → Work**, click the monitor on which sessions may open windows, for example to test a game. Every other computer has its own choice on the **Machines** page. Without a choice nothing changes.

### Better

- **No consoles that pop up.** Sessions are told to start command windows and other helpers hidden.

## 0.13.1 - 2026-12-31

### Better

- **Sessions leave your screen alone.** Every session that starts from now on is told not to bring windows to the front, minimize them or move your mouse and keys while you work. If a check really needs that, it asks you first.

## 0.13.0 - 2026-12-31

### New

- **Review while building.** The reviewer can check finished parts while the engineer goes on with the next one. What it finds goes straight into the running session, so mistakes are fixed before more is built on top of them. Turn it on for a project under **Project settings → How work runs**. It is off at first and counts for new plans.
- **You choose the parts.** The planner sorts the points that count as done into up to four groups, called gates. You can change them before the work starts, or keep the review only at the end. The objective shows which gates have passed.
- **Own copy for the reviewer.** It gets each part as a commit, together with everything that was already built, so nobody has to wait and nothing changes under its hands.

## 0.12.1 - 2026-12-31

### Better

- **The project settings are easier to read.** They have a menu on the left like the main settings: How work runs, Unattended work, Roles and General. Switches are visible at once, without opening a box first.
- **The automations are in two groups:** planning and starting, and finishing.
- **Links open the right part:** a problem with syncing leads to the repository, and a stop of automatic starts to Unattended work.

## 0.12.0 - 2026-12-31

### New

- **See what each model can do, and switch parts of it off.** Settings → Models lists the models of each provider that is on, with their context size. **Use it** off: the model is not offered for new teams, plans and suggestions any more, while steps that have it keep it. **Pictures** or **Sound** off: work that needs it is not moved to this model, and its sessions measure instead.

### Better

- **Switches count for one provider.** If sound does not reach a model through one provider, you can still use it through another. This table replaces "Models that can hear", and what you switched off there stays off.
- **Sessions know when their model gets no pictures.** They measure, and list what you should look at.

## 0.11.6 - 2026-12-31

### Better

- **Code blocks have a Copy button**, in the chat with the lead and in reports. Blocks inside a numbered list are shown as blocks too.

### Fixed

- **The lead no longer counts paused sessions as working.** It thought that all places were taken while some were free. It now names the sessions that work, those that are paused and those that wait for quota, and counts each computer against its own limit.

## 0.11.5 - 2026-12-31

### New

- **Sessions on another computer can listen to recordings.** A session there opens a clip, the clip goes to your main computer, and the plugin there gives the sound and the pictures to the model. The other computer needs only Workstreams. Both computers need this version, and the plugin on the main computer has to support it.

### Better

- **Steps that listen can run on every computer again** from which sound reaches the model.

## 0.11.4 - 2026-12-30

### New

- **What a step keeps goes along to the next computer.** Recordings, logs, pictures and measurements that a step puts aside for later ones are copied when the next step runs on another computer, and come back afterwards. Before, a reviewer on the laptop could not open what was made on the main PC. Programs, links and files that look like keys or passwords are left out, and it is at most 200 MB for each objective.

## 0.11.3 - 2026-12-30

### New

- **Workstreams knows which models can hear.** It looks this up once a day in OpenRouter's public list and tells it to planners and to sessions that work with sound. Sound does not reach a model on your account? Switch it off under **Settings → Models → Models that can hear**.

### Better

- **Models that cannot hear review sound by measuring.** They use spectrograms, loudness, pitch and transitions, never claim to have listened, and list what you should listen to yourself.
- **Steps that listen run on this computer.** Sound cannot reach a model on another one yet. You can still choose a computer for a step yourself.
- **A session that changes computers is told so.** It knows that files which the step before kept there are missing here, and makes them again.

### Fixed

- **A listening step is not moved to a model that cannot hear.** Sessions guessed which model could, and named the wrong one. The step now keeps its model, and the card tells you when a model cannot hear.

## 0.11.2 - 2026-12-30

### Better

- **The menu stays at the top when you scroll.** So do the lines below it, such as a question for you, an error or **All work is paused**. Only the content of the page scrolls.

## 0.11.1 - 2026-12-30

### Fixed

- **A part of a milestone waits for your answer before it is merged.** If its last step asked "Do you approve this?" while other parts still had work, it was merged at once, and nobody acted on a "no". Now your answer goes back to the role that asked, and changes are made before the merge. Other parts go on meanwhile, only those that build on this one wait too.
- **The last role of an objective knows that its question holds the work.** It was told that the work goes on with its recommendation meanwhile, which is true only for the roles before it.

## 0.11.0 - 2026-12-30

### New

- **Tests on several computers at the same time.** Does your work have to run on a strong PC and on a laptop? Turn it on under **Project settings → Tests on several computers**, for each project by itself. Such tests then start together on the same version. The next step, also a fix, begins only when all have reported, and it gets every report with the name of the computer.
- **Go on without it.** If a computer is off, you can leave its test out. The next reports say that it was not tested there.

## 0.10.4 - 2026-12-30

### New

- **Workstreams has a wiki.** It explains every page and setting in short, with pictures, and says what to do when something does not start. You find the link under Settings → Updates → Help.

## 0.10.3 - 2026-12-30

### Better

- **You choose how much a Discord channel shows.** From the start it shows what is asked and why, and leaves out commands, code, what a plan holds and files. A button such as **Show the command** opens those only for you. If nothing is left out, there is no such button and you answer as before. Under Settings → Discord you can also show only the ID, or everything.

## 0.10.2 - 2026-12-30

### Better

- **The direction only goes to roles that need it.** A role gets the long text if its own assignment mentions the direction. A mention in the objective is no longer enough, because that sent it to every role of the team.

## 0.10.1 - 2026-12-30

### Fixed

- **Roles can read the direction they are told to follow.** Only planners and plan reviewers got its text. A role whose assignment or objective said "read the direction" looked for a file that does not exist, and asked you for it. It now gets the text.

### Better

- **The direction fits the window.** The text scrolls by itself, to read and to edit, and the buttons stay in view.

## 0.10.0 - 2026-12-30

### New

- **A To do column on the board.** It holds plans that you approved to start later, and work that you paused or stopped. **Start** or **Continue** is on the card. Needs attention only has what needs a decision or a fix from you.
- **Questions of a paused milestone wait with it.** Its card in To do says how many there are. They are back under Needs attention when you continue it.
- **A click on the name at the top leads back to the board.** Another page can take its place under Settings → Work, and Workstreams then opens with it.

### Better

- **Paused work no longer holds up automatic starts.** Nothing new starts while three items wait for you, and what you paused yourself does not count for that any more.

## 0.9.5 - 2026-12-30

### New

- **Private messages in a public Discord channel.** **Keep the content private** under Settings → Discord is on from the start. The channel only gets the ID and what it is about. People who may reply press **Show it to me** and get the text, the file and the buttons in a message that nobody else sees. The answer stays there too. Turn it off to have everything in the channel as before.

### Better

- **The board has the full width for your objectives.** The project cards beside them are gone, because the Projects page lists every project. If a project itself needs you, a button above the objectives says so.
- **More room for your work.** The name, the menu and the buttons at the top share one line. In a narrow window the menu gets a line of its own. The tour has moved to Settings → Updates.

## 0.9.4 - 2026-12-30

### New

- **All your projects beside the open one.** The Projects page has a list on the left that stays there, also while you look at an objective. It shows how many sessions work in each project and how many things need you. When you change the project, you are back where you last were in it. Click the open project to get to its first page.

### Better

- **A paused project is only shown under Projects,** in a group of its own. The line about it on the other pages is gone, and so is its place in the lists of the Lead page and in the project filter. History and Costs still count what was done.

## 0.9.3 - 2026-12-30

### Fixed

- **You are back where you were after every update.** Workstreams came back only after an update that was started on its own page or installed by itself. Now it also does when it is reloaded in any other way. If you were elsewhere in DSH, or go on there meanwhile, you stay there.
- **The chat with a lead jumps to your message when you send one.** Before, it stayed where it was if you had scrolled up.

## 0.9.2 - 2026-12-30

### Fixed

- **Logs that a later role needs are no longer deleted.** Every worktree has a folder `.scratch/keep` that stays until the worktree is removed. Roles put the logs of their runs there and name them in the report, so a reviewer can check them. The rest of `.scratch` is still emptied after each step. The folder holds up to 200 MB, and does not travel to other computers.

## 0.9.1 - 2026-12-30

### New

- **Change the model and effort of a lead in its chat.** Both are next to **Send**. The same chat goes on, and the change counts from its next step. If you change them in DSH, the page shows that too.

### Better

- **Rounds for small faults no longer repeat the full test suite.** Testers run only the tests for what the fixes changed. If only notes or documents changed, nobody tests and the review is enough. The full suite runs again only if the fixes changed code that much depends on, and then in one role.
- **With testers on several computers, the full suite runs once.** The others test only what can come out differently on their computer.

### Fixed

- **The first role no longer looks busy while its plan is checked.** The steps of an objective said "Checking the plan" for the plan reviewer and for the first role of the team too. That role now says "Not started".

## 0.9.0 - 2026-12-30

### New

- **Pause a whole project.** The page of a project has **⏸ Pause project**: at once, or after the current steps. Nothing in it starts until you resume it, and then the same sessions go on where they were. Its places and its share of the quota go to your other projects.
- **A paused project is out of the way.** The board, the timeline, the agents, your notifications and the list of what needs you leave it out. One line says so, with **Show** and **Resume project**. The history and the costs keep everything.

## 0.8.3 - 2026-12-30

### Better

- **An objective that is far too big becomes a milestone in every project.** Planners no longer need **Split for speed** for that. Without it they do so only if the work is far too big for one team, or is clearly several separate features. With it they also do so if the parts can be done side by side.

## 0.8.2 - 2026-12-30

### New

- **An objective that is too big can become a milestone.** With **Split for speed** on, the planner of a single objective can say that it is really several pieces of work. It then plans them as a milestone in the same session. That plan is approved like any other.
- **You can switch it yourself, in every project.** A proposed team has **Too big for one objective?**, and a plan that was one objective before has **Plan it as one objective**. After that the planner does not suggest a milestone again.

## 0.8.1 - 2026-12-30

### New

- **Choose how many objectives a plan may have.** With **Split for speed** on, a number under the switch sets the most objectives in one plan, from 2 to 100. It starts at 25. If a plan has more, the planner joins small ones once. If the work needs more, it tells you where to cut it into two milestones.

### Better

- **You can add up to 100 objectives to a plan yourself.** Before it was 25.

## 0.8.0 - 2026-12-30

### New

- **Split for speed.** A switch for each project, under **Project settings → How plans are split**, off at first. Planners then split a milestone into up to 25 small objectives that run at the same time, and keep the longest chain of objectives that wait for each other as short as possible.
- **QA only at the big checkpoints.** With the switch on, small objectives are built and reviewed without QA. QA and the full test suite come where large parts join, and always at the end. A single objective can do without QA too, if its change is small. A reviewer always checks.
- **See how much of a plan runs side by side.** Every plan of a milestone shows how many objectives it has, how many can run at once and how long its longest chain is. With the switch on, you can choose for each objective whether QA works on it.

### Better

- **Plans that are mostly a chain go back to the planner once.** With the switch on, it has to shorten the chain or say why that is not possible. You see the reason on the plan.
- **Larger plans.** You can add up to 25 objectives to a plan, before it was 10.

A milestone is finished earlier this way, but it uses your quota up faster, and some faults show only at a checkpoint.

## 0.7.1 - 2026-12-29

### Better

- **The text box of the lead stays at the bottom of the window.** The chat fills the room above it, in a window of any height, so you no longer scroll down to write. A question from the lead now appears in the chat as its newest message.

## 0.7.0 - 2026-12-29

### New

- **Every role has a job.** The job says what a role does: it makes something, checks it, tests it or researches. Its name, scope, model and tools no longer change how Workstreams treats it. Your roles and running plans got jobs from their names and scopes: check them under **Teams → Roles**, where you can also change the job of several roles at once.
- **A list of jobs that you can extend.** Under **Teams → Jobs** you add jobs of your own, such as a translator or a legal reviewer. Choose what kind of work it is, and it works like the built-in ones.
- **Work that belongs to one job.** A job can have work that no other role may do, with the file types that go with it, and instructions for every role with that job. The rule that 3D art goes to the 3D Artist is now such a setting. Change it, remove it, or make your own.

### Better

- **Planners choose by job.** They first decide which jobs the work needs, then take roles that have them. They can suggest a new job for a new role, which always waits for you.
- **Planners may use roles with full access like any other.** Plans with such roles still wait for you.
- **Time and cost of QA count as reviewing,** also when it may write files. Before, they were shown as building.

### Fixed

- **Reviewers with full access review again.** A reviewer was only recognised by its read-only scope. With more rights it could not send work back, and later findings went to the reviewer instead of the role that made the work.

## 0.6.1 - 2026-12-29

### Better

- **Cheaper steps are not taken for cheaper work.** **Costs → Efficiency** now shows how many steps an objective takes before and after each change. If objectives need so many more steps that nothing is saved, the verdict says so and is amber instead of green.
- **Moving roles to another model.** The page says that such a change is only judged fairly with **All models**.

## 0.6.0 - 2026-12-29

### New

- **See whether your work gets cheaper.** **Costs → Efficiency** shows what a step of work costs over hours, days or weeks, what each finished objective cost, and how much of that was rework. How often reviews send work back is next to it, so that cheaper does not quietly mean worse.
- **Find out what a change brought.** Add what you changed, for example a setting or a team, and the charts show it as a line. After two days with enough work, the page says whether steps got cheaper or whether it can be chance.
- **Ideas for saving tokens.** Workstreams looks at how your sessions used their context: summaries that come too often, tools and skills nobody uses, and long waits. It estimates what a change would save and gives you the steps, also as a task for a chat. No model is asked, and it changes no setting by itself.

After the update, the sessions of the last five weeks are read once more in the background. Until that is done, this page may not show everything.

## 0.5.31 - 2026-12-29

### Better

- **Change scopes and tool instructions of several roles at once.** The bar for ticked roles under **Teams → Roles** now also sets what the roles may do, and replaces, adds or removes their tool instructions. You can combine this with a model and an effort. Full access asks you once more first.

## 0.5.30 - 2026-12-29

### New

- **Change the models of several roles at once.** Under **Teams → Roles**, tick the roles you want and choose a model, an effort or both. The bar shows what changes for each role before you save it. The search also finds roles by their model, for example to move every role from one model to another.

## 0.5.29 - 2026-12-29

### Better

- **Reviewers build and test without asking you.** A read-only role had to ask for every command that writes anything, even a build in its own copy of the project. That is now allowed by itself. You are still asked for everything outside that copy.
- **Throwaway files stay with the work.** Every worktree has a folder `.scratch` for trial copies and builds, so they no longer fill the temp folder of your user account. Git ignores it, and it is emptied after each step.

## 0.5.28 - 2026-12-29

### Fixed

- **Answers reach another computer also after an update here.** If a session there was waiting for your permission or an answer while Workstreams was updated on the main computer, every answer to it failed. It now gets through as soon as the two are connected again.

## 0.5.27 - 2026-12-29

### Fixed

- **Discord: long commands can be allowed there again.** If the bot may not attach files in a channel, the whole command now comes as a few messages, followed by the one with **Allow once**. Long plans and questions do the same. Before, only **Do not allow** was offered, next to a hint about an attached file that was not there.

## 0.5.26 - 2026-12-29

### Fixed

- **Long plans arrive whole.** Final answers were cut at 32,000 characters. A longer corrected plan could not be read then, and you got the old one with its known faults. Long reports could lose their result the same way. A plan that was lost like that is read again by itself after this update, and goes on to its check.

### Better

- **A plan that cannot be used goes back to its planner first.** It is told what is wrong and sends the plan once more, before you see anything.
- **Nothing is shortened without a word.** If a point of "Counts as done when" is too long, the planner words it anew. Planners may also write more than the suggested length when a requirement would get lost.

## 0.5.25 - 2026-12-29

### Better

- **Agents run commands themselves.** They no longer hand you installs, builds or packaging as steps to type. If the sandbox stops such a command, they ask, and you allow it with one click. You only get steps for what a command cannot do: administrator rights, a test with your own hands or hardware, or somebody else's PC.

## 0.5.24 - 2026-12-29

### Fixed

- **Finished work of another computer is no longer stuck there.** If a QA here had written notes and sent the work back, the next step on another computer did not get those notes, and its result could not come home: "Nobody waits for this". The notes now go along, and changes from both sides are joined.
- **"Retry commit" works for steps of other computers.** It always failed with the same message. Work that was stuck is fetched by itself after this update.

## 0.5.23 - 2026-12-29

### New

- **Set the full test runs at once for every computer.** The Machines page has this number on each computer, next to its sessions at once. For another computer it works as soon as Workstreams there is updated too. It starts at 1.

### Better

- **Both numbers of this PC can be changed on the Machines page.** Before, it only pointed to the settings. They are still there as well.

## 0.5.22 - 2026-12-29

### New

- **Every plan says what counts as done.** The planner writes a short list of points that can be checked. The team works by it, the reviews judge by it, and only you can change it: before you approve a plan, or later. The list stands at the top of the objective's page, and a milestone shows it under each of its objectives.
- **Another approach instead of the same fix again.** If a finding is unchanged after two fixes, an Adviser looks for a different way before anybody works on it again. If that does not help either, the work comes to you, even if rounds are left.
- **The lead can write the lists for older plans.** The page Lead shows which work has none and has a button for it. You get one card with all lists and can change every point.

### Better

- **A new round knows what happened before.** It gets the open findings of all earlier rounds with their reasons, which round it is, how many there are, and where the full reports are. Before, it only got the last report.
- **Reviews name everything once.** The first review lists all it finds, grouped by cause and with every place. Later ones say of each earlier finding whether it is fixed, better or unchanged. Something new in work that did not change sends it back only if it is serious.
- **QA reports in the same form as reviewers,** also when it may write files. What it lets pass is now on the list of known gaps too.

## 0.5.21 - 2026-12-28

### Fixed

- **Questions and permission requests show up again with DSH 0.4.** Workstreams saw that a session was waiting, but not what for. The request was only in the window of DSH on the computer where the session runs.
- **An answer for another computer does not get lost.** If the connection breaks at that moment, the question comes back.

## 0.5.20 - 2026-12-28

### New

- **Small faults can be fixed before the work is finished.** When only faults marked **Should** are left, the team that did the work can fix them in the same objective, and its reviews check that. No new plan, worktree or merge is needed. Switch on **Auto-fix small faults** in the project settings, or choose **Fix gaps now** below the known gaps before you accept the work.
- **Known gaps say who can fix them.** Reviews name the role that a gap needs. If the team does not have it, such as a 3D Artist, the gap stays on the list for later and says so. The same goes for what only you can do.

## 0.5.19 - 2026-12-28

### Better

- **A question shows what you have to do.** When a session asks you to test something first, the card shows the steps above the question, under **Do this first**. You no longer have to look for them in the report. This also works for questions that already wait, and in Discord.
- **Questions stand on their own.** Sessions are told not to point to something "above" or in their report. If a question still does, the report is already open below it.

## 0.5.18 - 2026-12-28

### New

- **Project memory has its own tab.** It is between **Work** and **Project settings** and shows everything planners read about a project: the excerpts of your notes with their files and dates, your owner notes and the latest results.
- **See what changed in a new version.** Each note is marked **New**, **Changed** or **Left out**, changed ones are compared sentence by sentence, and a note that was left out says why. You can now also keep the older version.
- **Right click a file link to copy its path.** Works for links in reports and questions. You get the path where the file is now, also when its worktree was cleaned up or another computer made it.

### Better

- **Live sessions show their computer.** The list behind **Live sessions** on the board says for each session which computer does the current step, as soon as you use more than one. Cards on the board name another computer in the same colour.
- **Fewer questions about the project memory.** You are no longer asked when only the order of the excerpts or their line numbers changed.

## 0.5.17 - 2026-12-28

### New

- **Talk to the lead in Workstreams.** The **Chat** view of **Lead** has a field to write in, and takes files you drop, paste or pick. A message you send while the lead works is read before its next step, and **Stop** ends what it is doing. The questions of the lead can be answered there too, and **Show earlier messages** looks further back. It is the same chat as in DSH, so you can go on in either place.

## 0.5.16 - 2026-12-28

### Fixed

- **The same question is asked only once.** When a question from an earlier step was still open after the last step, the page showed it twice, and only the second answer let the work go on.

## 0.5.15 - 2026-12-28

### Better

- **A step moves on when a computer refuses it.** It was blocked before, and **Continue** often sent it to the same computer again. Now another one takes it, and the history says which computer refused and why. If the others are full or away, the step waits. If none is left, it is blocked and names each computer with its reason. A step that is set to one computer, or has unfinished work there, does not move. **Continue** asks every computer again. If the step is waiting, pause it first.

## 0.5.14 - 2026-12-28

### Better

- **Check again.** On **Machines**, a button beside **Install** and **Copy install command** looks for the tools of a computer right away, and the page says when it was last checked. Before, you had to wait up to ten minutes.

### Fixed

- **A tool you install by hand is found without restarting DSH.** Rust, for example, still showed as missing on a computer where DSH was already running. The computer itself needs this version for that.
- **Steps start also where new chats have full access.** If that is the default in DSH, every step without full access was blocked with "Set this session to workspace-write with Ask approval, then recheck". Now Workstreams gives each of its new sessions the rights of its role before the first prompt. Your default and your own chats stay as they are.

## 0.5.13 - 2026-12-28

### Better

- **Missing tools on a computer are hard to overlook.** On **Machines**, the list "Missing for your projects" is now an amber box at the top of an opened computer, with **Install** beside it. The line of a closed computer says what is missing too.

## 0.5.12 - 2026-12-28

### Better

- **The backlog on the project page has the same parts as on the Board.** Fixes for known gaps, what is ready to start, what waits for other work and what is on hold each have their own heading. Before, everything was one long list, and new work was easy to miss in the middle of it.

## 0.5.11 - 2026-12-28

### Better

- **The Lead page is easier to follow.** It shows one project at a time, with the others in a list beside it, and starts with the one that has something to decide. **Proposals**, **Chat** and **Direction** are separate views under it.
- **Proposals are a short list.** One is open, the others are a line each. After a decision the next one opens.
- **A changed direction shows only what changes.** The rest of the text is one click away.
- **The direction is there to read.** Its headings are listed beside it, and **Edit** opens the text.

## 0.5.10 - 2026-12-28

### New

- **Default models for planning.** Choose a default planner and a default plan reviewer under **Settings → Models**. Every new plan starts with them, for objectives and milestones, also when your backlog starts by itself. You can still choose others for each plan.

## 0.5.9 - 2026-12-28

### Fixed

- **The Timeline shows a pause only where it is.** Pausing one objective or milestone marked the whole Timeline as paused. Now that is a striped bar in the row of the paused objective, and only **Pause all work** marks everything.

## 0.5.8 - 2026-12-28

### Fixed

- **Links to files of another computer open.** A report of a session that worked there named its files as they are called there, and opening one said that it does not exist. Now the copy that came here with the finished step opens, also from reports you already have.

### New

- **Files that are still on the other computer come here when you open them.** That goes for steps that are still at work, and for files that Git leaves out, such as screenshots in a build folder. Both computers need this version for it.

## 0.5.7 - 2026-12-28

### New

- **Unfinished work survives the loss of a computer.** While a session works on another computer, a copy of what it changed comes here every few minutes, and when you pause or stop it. The session does not notice.

### Better

- **Started work stays on its computer.** Only when you remove that computer, or choose **Go on elsewhere**, does a new session take over. It goes on from the last copy that arrived here. Without one, the step starts from the beginning, and the page says which it is.

## 0.5.6 - 2026-12-28

### New

- **A step can be bound to one computer.** A plan can ask for it when a step only makes sense there, for example a test of that computer. You see it in the plan, on the page and in Discord, and can change it before you approve. It also works for each step of a milestone's objectives.
- **Choose the computer of a step yourself.** Open a step that has not started and pick it under **Runs on**. All other steps still go wherever there is room. The choice counts more than an exception for the role.
- **A session that is on the wrong computer can say so.** Its suggestion then only moves the steps, and you agree with one click.

### Fixed

- **Paused sessions no longer look as if they took a place.** The Machines page counted them, although new work started all the same. They are now listed separately.

## 0.5.5 - 2026-12-28

### Fixed

- **A project on the Machines page opens wherever you click its row.** Only the left part reacted, not the exceptions and the arrow on the right.

## 0.5.4 - 2026-12-28

### Fixed

- **Work starts on another computer again when that computer already has part of the code.** It stopped with "Git could not read the project code that arrived" when another objective had brought the newest state of the project there first. Only this PC needs the new version.

## 0.5.3 - 2026-12-28

### New

- **Approve a plan from Discord without starting it.** Next to **Approve and start** there is now **Approve, start later**, for objectives and milestones. You can also reply `later`. The plan then waits in the backlog, as on the page.

## 0.5.2 - 2026-12-28

### New

- **See how full the drives are.** Each computer on the Machines page has a small bar for the drive with the worktrees, and says how much is free. It turns orange below 60 GB and red below 20 GB.

### Fixed

- **The free space of this PC was that of another drive.** It was read where Workstreams keeps its data, not where the worktrees are.

## 0.5.1 - 2026-12-28

### Fixed

- **Installing several tools no longer fills the page.** The list on the Machines page kept every earlier state of each download. Now each tool has one row that says how far it is.

## 0.5.0 - 2026-12-28

### New

- **Workstreams knows which tools a project needs.** It reads them from the files of the project, for example Godot 4.8, .NET 10 or Python. Another computer only gets work that it has the tools for. You can change the list on the Machines page, answer a few open questions there, or have a short session check it.
- **Install what is missing with one press.** Node, Python, .NET, Godot and Blender are loaded from their makers, checked, and unpacked into a folder beside the worktrees. Nothing else on that computer changes. For other tools you get the command to copy.
- **Sessions find their tools by themselves.** On another computer the right versions come first in every command, and each session is told where they are.

### Better

- **A new Machines page that stays readable with many computers.** Each working computer has one line, free ones are only names. Each project shows what it needs, how many computers can run it, and your exceptions. It says something only when work really waits.
- **A new computer works on all your projects**, also those you add later. You can choose only some of them, for example for the computer of a friend. Computers you added before keep the projects they had.
- **Exceptions instead of switches.** Say that a project or a role never runs on a computer, or only on one. Your old settings were carried over.
- **Work goes on without a lost computer.** The Machines page can move it elsewhere. What was changed over there since the last finished step is then left out, and it says so first.

### Fixed

- **An accepted change of direction shows at once.** The direction was saved, but the field on the Lead page still had the old text and called it unsaved.

## 0.4.3 - 2026-12-28

### New

- **Pause now for one objective or milestone.** Its sessions, tests and commands stop within seconds, and other work can use the free places. Continue lets the same sessions go on where they were. A test that was running starts again. Pausing after the current step is still there.
- **See what a lead is doing.** Its card shows the end of the chat, and which tool it uses right now. So you see that it works without opening the chat.

## 0.4.2 - 2026-12-28

### New

- **Update your other computers from this one.** The Machines page says which version runs there, and a button installs the one you have here. It waits for the sessions there to finish. A computer with an older version than this one has to be updated there once first.

### Better

- **Two versions that do not fit can do no harm.** Sessions on the other computer then wait and go on when both fit again. Until now only new ones were held back. Small differences still do not matter.

### Fixed

- **Workstreams that was added with DSH's Add Plugin button can update itself.** Before, it said that it is not a Git clone. Remove it under Plugins and add it again once to get this version. Your board and settings stay.

## 0.4.1 - 2026-12-28

### Fixed

- **Work no longer stops because another program reads the board file.** A backup, a virus scanner or a search index could have it open at the wrong moment on Windows. Workstreams then stood still without a word until DSH was restarted.
- **Another computer keeps working after a small update.** Until now both had to have exactly the same version of Workstreams.
- **You are told when the board cannot be saved.** For example on a full disk: the page and Discord now say so, and what to do.

## 0.4.0 - 2026-12-27

### New

- **Your other computers can take sessions.** The new page **Machines** adds a laptop or a second PC with a code. It runs sessions in its own copy of the project and sends the finished work back. The board, merges and your decisions stay on this one.
- **You choose what runs where.** Allow a computer per project, give it a number of sessions, or keep this PC free. A role can ask for a system, memory, graphics memory or a tag of your own.
- **No accounts on the other computers.** Their sessions use the models of this one, so sign-ins, quota and limits stay in one place.
- **A lost connection loses nothing.** The session waits and goes on by itself when the contact is back. You can pause a computer on either side, for example before a trip.

### Fixed

- **Models stay available without a quota source.** On a new board they disappeared after the first restart of DSH. If that happened to you, press **Offer models without quota data** in Settings.

## 0.3.2 - 2026-12-27

### Better

- **Back while you edit a card of the lead.** It returns to the choice between editing and telling the lead, and keeps what you typed. **Undo my changes** only shows when there is something to undo.

## 0.3.1 - 2026-12-27

### Better

- **Tell the lead what should be different, right on its card.** **Change** now offers two ways: edit the text yourself, or say what you want and let the lead make a new version. The new card shows what you asked for and what became different. If the lead has a question or disagrees, its answer is on the card.

## 0.3.0 - 2026-12-27

### New

- **The lead of a project can propose changes.** Talk about what you want, and the lead puts it on the page **Lead** as a card: a new objective or milestone, another order, pausing, going on or giving up, a message to a working session, or a new direction. Nothing happens before you press **Do it**. With **Change** you edit the text first, and with **No** you can tell the lead why. A new direction shows which lines come and go.

### Better

- The tab **Lead** shows how many proposals wait for you.

## 0.2.80 - 2026-12-27

### New

- **Talk to the lead of a project.** The new page **Lead** has a chat for each project. The lead knows the board, plans, reports, reviews, known gaps, quota and costs, and reads your files. Ask what is stuck, whether something exists already, or what should come next, and let it write the goal of your next milestone. It only reads: you still press every button yourself. It uses quota only when you write to it.
- **A direction for each project.** On the same page you write down the goals, what comes first, what waits and what was decided. Every planner and plan reviewer gets it, so new work fits it.

## 0.2.79 - 2026-12-27

### New

- **A second model can check a plan before you get it.** Choose a **Plan reviewer** next to the planner. It reads the plan and your project, and looks for missing requirements, wrong claims, a bad order and objectives that change the same files. What has to change goes back to the planner, and the plan is checked again. You get the result, with what is still open at the top. It is off until you choose a model. A project remembers the choice for its milestones; for a single objective you choose it each time.
- **No waiting for that check when you do not want it.** **Show me the plan now** skips it, for example when the model has no quota. How often a plan may go back is under Settings → Work.

## 0.2.78 - 2026-12-27

### Fixed

- **A changed model stays changed.** When you approved another model or team for a review, the old step came back in the next round or after a merge conflict, still on the old model, and asked you again. Now the model you approved is used from then on.

## 0.2.77 - 2026-12-27

### Better

- **A mistake on the page no longer leaves a black screen.** The part that failed says what went wrong and offers **Try again**. The other tabs keep working.
- **Quota says when it is still working out what 1% is worth.** The amounts show **--** with the reason, and appear by themselves. Before, they were missing without a word.

### Fixed

- **Workstreams was black when you came back to it** from another page of DSH. This was new in 0.2.76.
- A milestone on **Timeline** can be collapsed again when no step is selected.

## 0.2.76 - 2026-12-27

### Better

- **Quota shows how old a reading is.** Look for **Last read** on each subscription.

### Fixed

- **What is left of a subscription keeps up by itself.** The page read it only when it was first opened, or when you pressed **Refresh quotas**. So it could be hours old, next to amounts in dollars that were up to date. Now it is read again when you open a tab, and every 15 seconds on **Quota**. Your limits and pacing always used a fresh reading.

## 0.2.75 - 2026-12-26

### Better

- **The page keeps up with your screen.** Clicking, hovering, scrolling, searching, and zooming and moving in the Timeline now take less than one picture of a 60 Hz screen. The Timeline gained the most: zooming needs about a fifth of the time.
- **A large board is as quick as a small one.** The page draws what is near the screen, and the rest when you get there. With nine times as many objectives and sessions it stays about as fast, where zooming used to stand still for a fifth of a second.

## 0.2.74 - 2026-12-26

### Better

- **The page is faster.** The tabs open in about two thirds of the time, and typing in the search field is several times faster. You notice it most while your computer is busy.
- **Much less work in the background.** The page used to load the whole board again whenever anything on it changed, with every old report. Now it gets only what changed.

## 0.2.73 - 2026-12-26

### Better

- **Open questions survive a restart.** When DeepSeek Harness restarts or crashes while a session waits for your answer, the question stays, on the page and in Discord. The session goes on with your answer, and not before. Permission requests cannot be kept, because each belongs to one action. The session asks again if it still needs it.

## 0.2.72 - 2026-12-26

### Fixed

- **Used in the last day** on Quota was too low after 0.2.71 when less than a day was measured. It now counts only the hours that were.

## 0.2.71 - 2026-12-26

### Fixed

- **Pacing and what 1% is worth** now only count the limit of days, such as the weekly one. Readings of a limit that refills every few hours were mixed in, so the numbers on the Quota page could be far off, and work could start too early or wait too long. This is right again at once, without a setting. With less than 2% used since 0.2.63, the page shows no value for 1% yet.

## 0.2.70 - 2026-12-26

### Better

- **Role statistics:** Teams now shows on one page how the work went, per role and per model, for one project or all of them. It joins "How each role does" from Agents and "Models at work".

## 0.2.69 - 2026-12-26

### New

- **Send a message to a session while it works**, with files if you like. The button is at its step, so you do not have to open the session. It reads the message as soon as its current action ends and goes on from there. The page shows when it was read, and later steps get it too.

### Better

- **Quota:** the share between projects now comes before the table of what still fits.

## 0.2.68 - 2026-12-26

### Better

- **What still fits:** Quota now shows how many more steps of each role fit into what is left, for each model, and what one step costs. So you can compare the same role on different subscriptions.

- **Questions with options** show them as options you can pick, as Discord already did. You can add something in your own words, or answer differently.

### Fixed

- Work that waits for pacing was blue and said "Queued" on the board. It now says "Waiting for quota" in the same colour as other work that waits for quota.
- QA may use what is kept for reviews, also when it has rights to write. Before, it was held back like building.

## 0.2.67 - 2026-12-26

### Better

- **Quota** shows clearly what each subscription is worth at API prices: 1% of it, what is left, and a full quota. That tells you how much work of a model fits into it.

## 0.2.66 - 2026-12-26

### Better

- **Usage is now two pages.** **Quota** shows what is left of each subscription and when work may start on it. **Costs** shows what the work would cost at API prices.
- **One card per subscription** under Quota: what is left, how much is to spare, its limits and its pacing. The bar is plain again; the numbers stand in a list below it.
- **Models at work,** the comparison of your reviewers, is now under **Teams**, where you choose the models.

## 0.2.65 - 2026-12-26

### Better

- **Limits and pacing** are together now, on one card per subscription under **Usage**: what is always kept free, what is kept for reviews, and the pacing. The section at the bottom of the page is gone. Your settings stay as they are.
- **Choose which projects share.** Each project has its own switch. One that is off starts nothing on paced subscriptions, and its waiting steps say so. New projects are off until you turn them on.
- The bar of a subscription marks what is always kept free, what is kept for reviews, and an even pace.

## 0.2.64 - 2026-12-26

### Better

- **Continuous pacing** looks at the whole week, not at the last hours: how much is left, compared with an even pace down to your target. If there is some to spare, steps start right away, also after a busy night. If not, what is left is spread evenly until the reset.
- **Usage** shows where an even pace would be now, and a waiting step says when there is room for it.
- On the first day after a reset there is no forecast any more, because it was far off.

## 0.2.63 - 2026-12-26

### New

- **Pacing per subscription,** under **Usage**. Each one can be **Off**, **Continuous** or on a **Budget**. It replaces the pacing per project; if you had that on, both subscriptions start with Continuous and your target.
  - **Continuous** starts a new step only while the forecast for the reset stays above your target. The forecast now uses the last hours instead of the average since the reset, and counts what running steps still need.
  - **Budget** hands out an amount per timeframe, for example every day at 08:00: a fixed one, or an automatic one that spreads what is left evenly until the reset.
- **Projects can share budgets,** for example 70% and 30%. If a step costs more than its project had left, that project pays it back to the others from its next budgets. A part that a project does not need goes to the others bit by bit.
- **Free use before the reset:** pacing can end some hours before, so that nothing is left over.

### Better

- With pacing on, the work that began first goes on first, and nothing overtakes it. If there is room for one step, one starts.
- You see what 1% of a subscription is worth now, measured from your own use.
- Workstreams starts far fewer Git processes: 2 instead of 6 for each check of a worktree. On a busy computer, steps start and finish sooner.

### Fixed

- The chart of the last 30 days under **Usage** shows its bars again.

## 0.2.62 - 2026-12-26

### Better

- **Filters on the board.** Next to the order of the lists there is a **Filters** menu. Its first entry is **Backlog categories by status**, on at first. The categories now stay in every order and while you search, and your choice is kept after a restart.

## 0.2.61 - 2026-12-26

### New

- **Known gaps are checked before you get the list.** Reviews write down gaps at different times, so some were already fixed by later work and some were named twice. Now one read-only session compares the list with the finished work first. What is already fixed, named twice or planned in another objective comes off, and you can still see it with the reason. It uses the model of the reviewer. Switch it off under **Settings → Work**, or skip a single check on the page of the objective.

### Better

- **A session that stopped with an error is told which error it was,** so that it can do the step another way instead of repeating it.
- **When a conversation holds too much, for example too many pictures or recordings, a new session takes over at once.** Before, the full one was tried three more times and then stopped for you. The new session gets the error and what the old one wrote down.
- **The backlog on the board has parts:** Fixes for known gaps, Ready to start, Waits for other work and On hold. Objectives made from known gaps were there before, but far down in one long list. Click a heading to fold its part.
- When you create an objective from known gaps, it opens, so you can request its plan or put it next right away.

## 0.2.60 - 2026-12-26

### New

- **A daily report in Discord.** Under **Settings → Discord**, choose a channel, a time and a time zone. Every day you get one message about the time since the last report: finished milestones, objectives and steps, how long sessions worked, what it cost by project and by model, what waits for you and what quota is left. **Send one now** shows it at once.
- It also shows where the time went: building, reviewing, testing and other long commands, and how long work waited for you, for quota, for a free session or for its turn to test. Spending is split by project, model and kind of work, next to the last 7 days and this month.
- If DSH was off at that time, the report comes as soon as it runs again.

### Better

- **Tidier settings.** They are now in five parts: Work, Models, Folders, Discord and Updates. Everything about Discord is in one place.

## 0.2.59 - 2026-12-25

### New

- **The timeline shows when all work was paused.** Bars stop at the pause and go on after it, and a marked column with its own total shows how long it was. That time counts neither as work nor as waiting for you.

### Fixed

- After a restart of DSH, a session could stand still for good while the page said it was running: a message for it had arrived just then, and nobody started it. It now goes on by itself after a few minutes, and the time in between does not count as work.
- Paused sessions are no longer listed as working.

## 0.2.58 - 2026-12-25

### Better

- **QA now sends its findings back by itself**, also when it may write files for its tests. Before, such a QA could only pass the work or stop it, so it asked you for "another team" to get a small fault fixed. Now the role that made the work fixes it, and the checks run again.
- When a session does ask for another team, its report now says so, with the roles and the reason. Before, the report left that part out.

## 0.2.57 - 2026-12-25

### Better

- When a model provider ends a session with an error, the task and the Discord message now say **what the provider said**, not only that the session was cut off.
- If the provider refuses the conversation itself, for example because a picture in it is too large, going on can never work. A new session now takes over by itself after one more try, with the work so far. Only when that one is refused too does the task ask for you.
- Restarts of DSH no longer count like errors. Before, a few restarts in six hours could block work that was fine.

## 0.2.56 - 2026-12-25

### New

- **Pause all work.** One button at the top stops everything at once, for when you need the PC for something else, or lets the running sessions finish their step first. **Resume all work** goes on: each session continues where it was. You can also let it go on by itself after some hours. Other sessions in DSH are not touched.

## 0.2.55 - 2026-12-25

### New

- **Options as buttons in Discord.** When a session asks you to choose between A, B and C in its report, the message has a button for each option. Several questions are asked one after another, and **Agree with the recommendation** is there when there is only a recommendation. **Other answer…** stays for your own words and files.
- **A fresh look at long reviews.** After every 5 rounds of changes, a new **Adviser** session reads the findings of all rounds, finds out why the work keeps coming back, and tells the next session how to finish. You can change the number under Settings, or switch it off with 0.

### Better

- **Conflicts in notes solve themselves.** When both sides only added lines or changed different sentences of a Markdown document, Workstreams combines them and keeps the text of both, without a session. If only documents are left to resolve, the work is not reviewed again. Code is never combined this way.
- The answer form in Discord shows the question. It used to cover the message, so you could no longer read what you were answering.
- Cards show the review round, such as **Round 3**.
- What is ready to accept says how many **known gaps** the reviews let pass, on its card and in Discord.
- A project gets a warning sign, and its page an explanation, when unattended work is on but nothing can start, for example because no plan in the backlog is approved.

### Fixed

- A reviewer who asked for "another team" with only the roles that were already there stopped the work until you answered. That now counts as a normal round of changes.

## 0.2.54 - 2026-12-25

### Better

- The card of a milestone says what the milestone itself is doing, for example **Resolving a conflict** or **Checking the merge**, and gets a dot like working objectives. **Running** now means that only its objectives are working.

## 0.2.53 - 2026-12-25

### Better

- **Waiting for quota** stands out on the board for queued work too, with its own colour. A milestone shows it when all its open work waits for quota. It is also shown while all sessions are taken.
- An objective that cannot start because its milestone takes in the current project version first now says so. It looked stuck in the queue.
- When the disk is slow after a restart of DSH, reading the sessions no longer holds up your clicks on the page.

## 0.2.52 - 2026-12-25

### Fixed

- After a restart of DSH, running objectives could stop with **Monitoring unavailable. Inspect DSH session.** although nothing was wrong with their sessions. They now go on where they were cut off. Objectives that already stopped this way go on by themselves after the update.
- An objective that was paused with this message lost its session as soon as it could be read again, and had to start a new one. It now keeps its session.

## 0.2.51 - 2026-12-25

### Better

- **Resolving conflicts** is now a switch per project, with the other automations under Project settings, Unattended work. Your setting was taken over for every project.

### Fixed

- **Always kept free at 0%** now really uses a subscription up. The extra share for each running session was still added.

## 0.2.50 - 2026-12-25

### New

- **Role library:** the Teams page has a second list with every role once. It shows which teams have a role and whether it differs between them. Change it there and it changes in all of them. New roles you approve in a plan are kept there, and planners use them before they suggest another one.

### Better

- The model of a role is easy to see in the team library: it stands apart from the responsibilities, with its fallback models and rights.
- All checkboxes are switches now.

### Fixed

- **Doing a step again on another model** still showed the model of the last session until the new one began. The step now shows its next model, and whether it waits for quota. Each report says which model wrote it.
- A QA role with rights to edit files was not recognised as QA when deciding who runs the full test suite.

## 0.2.49 - 2026-12-25

### New

- **Updates by themselves:** Workstreams can install a new version when you have not used it for a while, 5 minutes at first. If you are on another page of DSH then, you stay there. Switch it on under Settings, Updates.

### Better

- **Less time spent on testing:** only QA runs the full test suite, once, on the finished work. Everybody else runs just the tests for what they change, also when a plan or project document asks for more. Without QA, the last role of the team runs it if the change needs it.

## 0.2.48 - 2026-12-25

### New

- **Fallback models:** give a role a list of other models, as long as you want. When its own model has no quota for a new session, the first one on the list that has some takes over. The role waits only when none has. You find this under Teams, in every plan, and on the Teams or Team tab of approved work.
- **Do it again on another model:** when a session stops with a question, you can have its step repeated on another model with one click. If the question names a model, it is already chosen. You can also change the team from there on, even if nobody suggested one.
- An agent can suggest another model in the same way as another team, for example when it has to judge sounds and its own model cannot hear.

### Better

- When you choose a model for later work, those without quota are offered too. The work then waits for it.

## 0.2.47 - 2026-12-25

### Better

- When a subscription has quota again, the work that waited for it goes first, in the order in which it began. New work starts only when nothing that waits can go on.
- Work in the queue that has to wait for quota moves to the top of the queue.
- The board shows what is next at the top of each list. You can switch to newest or oldest first.

### Fixed

- A session that was refused by its provider notices a quota reset at once, not up to 30 minutes later.

## 0.2.46 - 2026-12-25

### New

- **Known gaps:** when a milestone or an objective is finished, the page lists the small faults and ideas its reviews let pass. Tick what you want fixed, and accepting puts one objective for them at the end of the backlog. It works for accepted work too.
- **Auto-create objectives for gaps** is a new switch under Unattended work. It is off at first.

## 0.2.45 - 2026-12-25

### Fixed

- Conflicts are listed only with the project, or for part of a milestone with that milestone. Work that is still going on was listed too, although there was nothing to resolve yet.
- The conflict warning appears only when something needs to be done, not while the work goes on.

## 0.2.44 - 2026-12-24

### New

- **Queued** at the top of the board lists what waits for a free session, next one first. Drag the rows to change the order.
- **Move to the top of the queue** on the page of an objective or milestone gives it the next free session, also before the next steps of running objectives.

## 0.2.43 - 2026-12-24

### New

- In projects with a Graphify graph, planners first ask it which parts and documents a request touches.
- Engineers and reviewers check what depends on shared code that changes, with CodeGraph or Graphify, so fewer callers are missed. Projects without these tools see no difference.

## 0.2.42 - 2026-12-24

### Fixed

- Dragging and zooming the timeline is smooth again. Showing the test times had made it slow.

## 0.2.41 - 2026-12-24

### New

- After an update, a window lists what is new, better and fixed since the version you had. **Settings → Updates → What's new** opens it again.

## 0.2.40 - 2026-12-24

### New

- The timeline shows how long tests and other long commands ran inside each step, and how long a session waited for its turn to test. This also covers older sessions.
- The timeline lists the longest tests and commands.
- Links to files and folders in questions and reports open on your computer. Folders and pictures open directly, other files are shown in their folder.

### Fixed

- Disabled buttons no longer show the loading cursor.

## 0.2.39 - 2026-12-24

### Better

- The forms for changing a plan or asking for changes list only the files you add now, not the earlier ones.
- An objective can have up to 100 files.

### Fixed

- A milestone could become ready to accept while its last step still had a question for you. It now waits for your answer.

## 0.2.38 - 2026-12-24

### New

- Attach files to an answer, a decision or a request for changes, on the page and from Discord.

## 0.2.37 - 2026-12-24

### Better

- The Update button is easier to notice.

## 0.2.36 - 2026-12-24

### New

- Decide everything from Discord: commands, plans, suggested teams and results. Each person needs the new right **May approve** for this.

### Better

- Long commands are shown in full before you allow them.

## 0.2.35 - 2026-12-24

### New

- Questions and permission requests of a running session appear on the page of its objective, and you answer them there.

## 0.2.34 - 2026-12-24

### Fixed

- The messages at the top of the page have some space below them again.

## 0.2.33 - 2026-12-24

### New

- Workstreams updates itself: an **Update** button appears when there is a new version. If the new version does not start, the one before comes back.
- Follow another branch or a fork under **Settings → Updates**.

## 0.2.32 - 2026-12-24

### Fixed

- A session that waits for your answer is no longer listed as live.

## 0.2.31 - 2026-12-24

### New

- Set how much of each subscription is always kept free, under **Usage → Limits**.

### Better

- Work that waits for quota says how much it needs and why.

## 0.2.30 - 2026-12-24

### Better

- One line at the top tells you how many questions wait for you, and leads to them on the board.
