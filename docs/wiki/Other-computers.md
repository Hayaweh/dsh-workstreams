Let a laptop or a second PC take some of the sessions. Your main computer keeps the board, decides what starts, and merges. The others run the sessions they are given and send the work back.

![The page Machines with several computers, what each is doing, and what each project needs](../images/machines.webp)

More computers give you room for more builds and tests, not more quota. They need no sign-in: their sessions use the models of your main computer.

## Add a computer

1. Install DSH and Workstreams on it.
2. On the main computer, open **Machines** and press **+ Add a computer**. You get a code that works for ten minutes.
3. On the other computer, open **Machines → Let this PC work for another one** and paste the code.

The other computer must be able to reach the main one, for example in your home network or through Tailscale.

## Where work runs

- **Workstreams checks what a project needs,** such as Node, .NET, Python, Godot or Blender, and gives a computer only work it has the tools for.
- **Check what … needs** lets a session look for everything else. Tools that Workstreams cannot check or install itself stand under **Also needed**, with the reason. They stop nothing, and **×** removes one.
- **Install** puts a missing tool on that computer, into the folder `tools` beside the worktrees. For others you get the command.
- **Exceptions** are yours: a project or role never runs on a computer, or only on one. Under **Roles** you set them for a role in every project. What a project says about the same role goes before, and is marked **overrides**.
- **One step** can be bound to a computer under **Runs on**, for example a test that only makes sense on the laptop.

**Files for later steps travel along.** What a session keeps for the next ones, such as recordings, logs or pictures, is copied to the computer that takes the next step, up to 200 MB for each objective. Programs and files that look like keys or passwords are left out.

Each computer has its own number of sessions at once. On that computer itself you decide two more things under **Machines**:

- **Take new work:** turn it off when you need the computer yourself. What runs now goes on.
- **Allow full access:** whether roles with [full access](Safety-and-data.md#full-access) may run there. Off at first.

## The same tools everywhere

The section **Tools** on the page **Machines** lists what your projects need, and which computer has which version.

![The section Tools: each tool with its version, and the computers that have it](../images/tools.webp)

- **Install the same everywhere** installs one version on all computers, into the folder `tools` beside the worktrees. One that is off now follows when it is back. What you installed elsewhere stays, but sessions no longer use it.
- **The version** is the newest one that is in a `tools` folder already, or else the one you have. To change it, type another one.
- **Python** gets the packages that the scripts of your projects import, in the versions you use now. If one does not exist for the agreed Python, the newest that fits is taken. What nobody makes for it is left out, and the page tells you.
- A computer without the agreed version gets no work of that project until it is installed. Your main computer goes on with what it has.

Workstreams can do this for Node, Python, .NET, Godot and Blender. Others, such as Git LFS, you install by hand with the command it shows.

**Big tools** such as ComfyUI are installed by a session. It puts them into the same folder, models included, and describes them there, so that later sessions find them.

**Tools nobody uses:** when no session used one for a month and no project needs it, **Machines** gets an amber mark. **Remove…** deletes its folder after a second question, **Keep** asks again in a month. Workstreams only sees what its own sessions do, so keep a tool you use yourself.

## Test on several computers at the same time

Does your work have to run on a strong PC and on a weak one? Turn on **Test at the same time** under **Project settings → How work runs**. It is off at first and counts for one project.

![The steps of an objective: QA has reported, the test on the laptop still runs](../images/together.webp)

- **They start together,** on the same version, each on its own computer.
- **The next step waits for all of them,** also a fix. It gets every report, with the name of the computer.
- **If one finds a fault,** the others still finish. After the fix, all of them test again.
- **They only report.** What a test changes in the project is put aside and does not become part of the work.
- **Is a computer off?** Its test waits. Press **Go on without it** in the step, and the next reports say what was not tested.

New plans put such tests together by themselves. In a plan you have already, tick **At the same time as the test before it** on a step that has not started, and choose a computer for each test under **Runs on**.

Everything else still runs one step after another: building, reviews, and a test that needs the result of another one.

## Take the laptop with you

Pause it on the page **Machines**, or just close it. Its sessions wait and go on when the contact is back. Do you need the work before that? **Go on elsewhere** continues from the last saved state.

## Not possible yet

- Projects with Git submodules
- Opening a session that runs on another computer

How the connection is protected: [Safety and data](Safety-and-data.md#other-computers).
