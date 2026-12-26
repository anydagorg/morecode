<p align="center">
  <img src="docs/assets/logo.svg" width="96" height="96" alt="The MoreCode logo: a code prompt in a rounded frame, with a blue dot">
</p>

<h1 align="center">MoreCode</h1>

<p align="center">
  Practise coding interview problems in Python, offline, on your own Linux machine.
</p>

<p align="center">
  <a href="https://github.com/timscave/morecode/releases/latest">Download</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#install">Install</a> ·
  <a href="#the-command-line-and-your-agent">CLI and MCP</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/accepted-dark.png">
    <img src="docs/assets/accepted.png" alt="A problem in MoreCode: the statement on the left, a Python solution on the right, and under it the result, Accepted, with every case correct, its CPU time and memory beside the reference solution's, and a solve time of 14:02 that beats the last best of 18:08">
  </picture>
</p>

MoreCode is a desktop app with the whole loop in one window: pick a problem, write Python, run it
against real test cases, see exactly what failed, fix it, and watch your progress grow. It comes
with the NeetCode 150, lessons on System design and Data engineering, a judge that runs on your
machine, and a wiki that explains each technique step by step. It is free and open source, and there
is no account to make.

## Who it is for

- **You are preparing for interviews in Python** and want a plan to follow, not only a pile of
  problems. The learning path says what to learn first, and Blind 75 and NeetCode 150 are ready as lists.
- **You want to practise anywhere.** On a train or with the Wi-Fi off, everything still works: the
  problems, the judge, the hints, the solutions and the wiki are on your disk. The app goes online
  only to look for a newer version of itself, and you can turn that off.
- **You want to keep your own record.** Your code, history and solve times stay in a folder on your
  machine, and are never uploaded.
- **You like the terminal, or practise with an AI agent.** Every feature is also a command and an MCP
  tool.

It may not be for you yet if you use another language or another desktop: solutions are in **Python
only**, and the desktop app is for **Linux only**. On Windows and macOS you can use the
[Docker image](#docker) in a browser (not yet tried on a Mac). There is no AI inside the app, no
leaderboard, and no sync between machines.

## Quick start

**1. Install it.** Download the file for your system from the
[releases page](https://github.com/timscave/morecode/releases/latest). On Ubuntu or Debian:

```sh
sudo apt install ./MoreCode-*-amd64.deb
```

On any other Linux:

```sh
chmod +x MoreCode-*.AppImage && ./MoreCode-*.AppImage
```

arm64, Docker and the details are under [Install](#install).

**2. Solve your first problem.** Open MoreCode, search for `two sum` and pick **Two Sum**. Write your
solution in the editor, then:

- **Run** (<kbd>Ctrl</kbd>+<kbd>Enter</kbd>) tries it on the examples and on your own test cases.
- **Submit** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd>) judges it on every case.
- <kbd>Ctrl</kbd>+<kbd>+</kbd>, <kbd>Ctrl</kbd>+<kbd>−</kbd>, or <kbd>Ctrl</kbd> and the wheel change the
  size of the code over the editor, and of the app's text anywhere else.

Stuck? Open a hint, one at a time, or the solution.

**3. Follow the learning path.** Once Two Sum says **Accepted**, open **Algorithms** in the sidebar, at its
**Learn** tab: Arrays & Hashing comes first, and each topic leads to the next.

## What it does

### Start from today

The app opens on Today: one line with your streak and your numbers (due and the time it takes,
solved, cards known), your last year of activity as a map with your best streak, the problems and
decks due for review, and the topic to pick up in each subject. No daily goal: a day counts when you
solve a problem, do a review, read a lesson, answer a card or take a quiz.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/home-dark.png">
    <img src="docs/assets/home.png" alt="Today: a streak and one line of numbers that counts the cards known too, the last year's activity as a map, and problems and a System design deck due for review with their topics">
  </picture>
</p>

### Choose what to practise

The NeetCode 150 and a few more, each with its statement, hints, test cases and a written solution.
Search by name, or filter by difficulty, topic, status and stars. Work through Blind 75 or
NeetCode 150.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/problems-dark.png">
    <img src="docs/assets/problems.png" alt="Problems with the Set filter on Blind 75: one list by topic, easiest topics first, each problem marked solved or not started, with its topics, its difficulty and a star, and the filters for topic, difficulty, status and Starred only">
  </picture>
</p>

### See exactly what went wrong

A wrong answer shows the input, your output and what was expected, with a diff. Keep the failing case
and every later Run includes it. The editor underlines mistakes as you type, offers quick fixes and
formats your code, with [ruff](https://docs.astral.sh/ruff/) built in.

Your code runs in a sandbox with no network, within the memory its problem allows. The app says so when your machine cannot give it the full sandbox.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/failed-dark.png">
    <img src="docs/assets/failed.png" alt="A submission judged Wrong answer, 8 of 10 cases correct: the first failing case is open with its input, the output 11 and the expected 7, and buttons for Diff and Keep as test case. The editor underlines an unused import">
  </picture>
</p>

### Know what to learn next

Learn puts the topics in order, in seven groups from the foundations to dynamic programming. Each
has a lesson to read, then its problems, and is done when both are. Nothing is locked: start
wherever you like.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/learn-dark.png">
    <img src="docs/assets/learn.png" alt="Learn: the learning path's topics in their groups, each with its reading time, its problems solved and a dot for its state. Arrays and Hashing, Two Pointers and Stack are done, and Sliding Window, the current topic, is in progress">
  </picture>
</p>

### Understand the technique, not only the answer

Every topic has a lesson: an overview, then a short page for each technique, with when to reach for
it, a template to start from, and problems that use it. Its animations go one step at a time, with the line of code
that each step runs.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wiki-dark.gif">
    <img src="docs/assets/wiki.gif" alt="Sliding Window's lesson at its part Variable window, stepping through an animation that finds the longest stretch of abcbad with no repeated letter, with the matching lines of code marked at each step">
  </picture>
</p>

The same pages open beside a problem, so you can read without leaving your code.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/wiki-beside-dark.png">
    <img src="docs/assets/wiki-beside.png" alt="A problem with the wiki page Variable window open under its statement, beside the code, with the solve timer running">
  </picture>
</p>

### Study system design

System design has its own page beside Algorithms: a lesson path, flashcards and quizzes, all in
the same Today and Review. The **Foundations** lesson covers networking, API design, data modeling,
database indexing, caching, sharding, consistent hashing, CAP theorem, back-of-the-envelope
estimation and the interview guide. Its parts are read one at a time, then practised with a deck of
50 cards and ten quizzes. The **Case studies** then design 19 whole systems, from a URL shortener to a
web crawler.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/system-design-lesson-dark.png">
    <img src="docs/assets/system-design-lesson.png" alt="A part of the Foundations lesson: Caching, with the lesson's parts beside the text and its progress">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/system-design-cards-dark.png">
    <img src="docs/assets/system-design-cards.png" alt="Cards & quizzes for System design: Foundations open into its ten parts, each with how many of its cards are known and its quiz, and the button Study the 3 due">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/system-design-quiz-dark.png">
    <img src="docs/assets/system-design-quiz.png" alt="A Foundations quiz after checking an answer: the right choice marked, the explanation and a link back to the Caching part">
  </picture>
</p>

### Study data engineering

Data engineering is the third subject, on a page of its own like System design's. It has seven
topics: **Foundations**, **Data modeling**, **Pipelines**, **Batch processing**, **Streaming**,
**Quality and operations**, and **Case studies**, which design whole systems from the questions
people ask to the checks at night. Its 43 lessons are told in pictures, nearly all about one made-up
shop, and each comes with five cards and a quiz. You need no product or cloud account to follow them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/data-engineering-lesson-dark.png">
    <img src="docs/assets/data-engineering-lesson.png" alt="A part of the Data modeling lesson: Grain and the star schema, with a drawing of one row of the sales table whose keys lead to the date, the product, the customer and the promotion, and the lesson's parts beside the text">
  </picture>
</p>

### Watch yourself get faster

The timer starts on your first keystroke (or from its play button), as a stopwatch or a countdown, and an
Accepted submission records how long you took. Turn that off in Settings if you would rather start it
yourself.
Come back to the problem next week and compare. Every submission is kept with its code, its CPU time
and its memory.

Each one also runs next to the reference solution **on your machine**. A solution that gives every
right answer but takes far more time or memory is not accepted: MoreCode says that it works, and what
to look for instead, however fast your computer is.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/history-dark.png">
    <img src="docs/assets/history.png" width="560" alt="The Submissions tab: four solve times going down from 31:40 to a best of 14:02, the list of submissions with verdict, cases, CPU time, memory and date, and a bar comparing the best one with the reference solution">
  </picture>
</p>

<sub>The pictures are of the real app, with demo progress. It has a light and a dark theme, and
follows your system's.</sub>

## The command line and your agent

The `morecode` command has the same features as the app and works on the same data. What you solve in the terminal
shows in the app, and the other way round.

```console
$ morecode problems --topic "sliding window" --status attempted
  ·  minimum-window-substring  Hard  tried

$ morecode submit climbing-stairs solution.py
  Accepted  5/5 cases   8 µs   0.2 MB
  1.1× the reference

$ morecode solve-times longest-substring
  #26  31:40  22 days ago
  #32  22:05  16 days ago
  #46  18:08  7 days ago
  #56  14:02  just now     best
```

`morecode --help` lists the rest, and `--json` on any command gives the answer to a script.
`morecode backup` saves all your progress to one file, and `morecode restore <file>` puts it back,
on this machine or another; your data lives in `~/.local/share/morecode`. `morecode reset` clears
all your progress after copying it to `backups/` there, where `morecode restore` finds it again.

`morecode mcp` is an [MCP](https://modelcontextprotocol.io) server, so an agent can be your coach: it
can pick your next problem, run your code and look at your history. It gets the hints and the solution
only if it asks for them, so it can help without giving the answer away. Most clients take an entry
like this one ([more on adding it](docs/architecture/cli-mcp.md#adding-it-to-an-agent)):

```json
{
  "mcpServers": {
    "morecode": { "command": "morecode", "args": ["mcp"] }
  }
}
```

The .deb puts `morecode` on your `PATH`. With the AppImage, [link it once](#the-appimage).
**Settings › Agents** in the app has the setup of Claude Code, OpenCode and other clients to copy
(and, from the AppImage, the link commands), and says when an agent last used MoreCode;
`morecode mcp setup` prints the same.

## Install

Download from the [releases page](https://github.com/timscave/morecode/releases/latest). Each
release has the same files for x86_64 (`amd64` for the .deb) and for arm64:

| Your system | Take |
|---|---|
| Ubuntu, Debian and others with `apt` | [the .deb](#the-deb): `MoreCode-<version>-amd64.deb`, or `-arm64.deb` |
| Any other Linux (Fedora, Arch, …) | [the AppImage](#the-appimage): `MoreCode-<version>-x86_64.AppImage`, or `-arm64.AppImage` |
| macOS or Windows | [the Docker image](#docker), in a browser: there is no desktop app for them yet |
| A browser, with no desktop app | [the Docker image](#docker) |

To check what you downloaded, put `SHA256SUMS` in the same folder and run
`sha256sum -c SHA256SUMS --ignore-missing`.

Your data is in `~/.local/share/morecode`. Removing or replacing the app leaves it there.

### The .deb

```sh
sudo apt install ./MoreCode-*-amd64.deb     # arm64: ./MoreCode-*-arm64.deb
```

Run it from the folder you downloaded to (`*` is the version). `apt` fetches what the app needs,
and it recommends `bubblewrap` for the judge's sandbox. Open **MoreCode** from your launcher, or run
`morecode-desktop`. The `morecode` command (the CLI and MCP server) is on your `PATH` at once.

Take the .deb on Ubuntu 24.04 and later. Ubuntu restricts unprivileged user namespaces there with
AppArmor, and the .deb installs a profile for the app that the AppImage cannot, so from the AppImage
the judge's sandbox is degraded: submitted code is less isolated from your files. `morecode doctor`
says what level your machine gets.

To remove it: `sudo apt remove morecode-desktop` (your data stays).

### The AppImage

```sh
chmod +x MoreCode-*.AppImage
./MoreCode-*.AppImage                       # opens the app
```

For the full sandbox, install `bubblewrap` from your distribution as well. `morecode doctor` says what
level your machine gets.

For the `morecode` command (the CLI and MCP server), link the AppImage once under that name. It runs
as the command when it is started by the name `morecode`, and as the app by any other:

```sh
mkdir -p ~/.local/bin
ln -sf "$PWD"/MoreCode-*.AppImage ~/.local/bin/morecode
morecode --version
```

If `morecode` is not found, log out and in once: Ubuntu puts `~/.local/bin` on `PATH` at login, and
only if the folder exists then. Keep the AppImage where the link points; if you move it, run the
`ln` again.

<details>
<summary><b>If it says <code>Cannot mount AppImage</code></b> (no FUSE)</summary>

The AppImage mounts itself with `fusermount3`. Where it is missing it prints
`Cannot mount AppImage, please check your FUSE setup`. Either install it (the package is `fuse3`:
`sudo apt install fuse3`, `sudo dnf install fuse3` or `sudo pacman -S fuse3`), or run the AppImage
unpacked, which needs nothing:

```sh
./MoreCode-*.AppImage --appimage-extract-and-run      # the app
APPIMAGE_EXTRACT_AND_RUN=1 NO_CLEANUP=1 morecode --version    # the command, through the link
```

`NO_CLEANUP=1` matters for the command: the server it starts runs from the unpacked files, which
stay in `/tmp` (about 590 MB) until it is cleared. Put both variables in your shell's profile, and in
the environment of an MCP client. On a machine with `apt`, the .deb needs no FUSE at all.

</details>

### Docker

The way to run MoreCode on **macOS and Windows**, and on Linux in a browser with no desktop app. The
app is the same; you open it in your browser. These steps are tried on Windows 11 with Docker
Desktop, but not yet on a Mac. Native apps for macOS and Windows may come later.

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (on Linux, Docker
   Engine is enough) and open it. It asks you to sign in: **Skip** is fine, MoreCode needs no Docker
   account. Docker Desktop must be open whenever you use MoreCode.

   On Windows, if Docker Desktop says **WSL not installed**, open PowerShell as administrator
   (right-click Start, **Terminal (Admin)**), run `wsl --install`, let Windows restart if it asks,
   and open Docker Desktop again.
2. In a terminal (Terminal on macOS, PowerShell on Windows), start MoreCode:

   ```sh
   docker run -d --name morecode -p 127.0.0.1:4400:4400 -v morecode:/data ghcr.io/timscave/morecode:latest
   ```

3. Get its address:

   ```sh
   docker logs morecode
   ```

   Open the address on the last `MoreCode is serving http://127.0.0.1:4400/?token=…` line in your
   browser, token included. The token is new each time MoreCode starts. The first start downloads
   the image and takes a minute; if there is no such line yet, wait a few seconds and run
   `docker logs morecode` again.

Your drafts, history and progress are in the `morecode` volume, not in the container, so they stay
when you stop, update or remove the container. Every command here is the same in PowerShell, Terminal and any
other shell.

| To | Run |
|---|---|
| Stop it | `docker stop morecode` |
| Start it again | `docker start morecode`, then `docker logs morecode` for the new address |
| Update it, keeping your data | `docker pull ghcr.io/timscave/morecode:latest`, then `docker rm -f morecode`, then the `docker run` line of step 2 again |
| Use the CLI | `docker exec morecode morecode problems`, and any other `morecode` command |
| Back up your data to `morecode-backup.db` here | `docker exec morecode morecode backup /data/backup.db --force`, then `docker cp morecode:/data/backup.db morecode-backup.db` |
| Restore it | `docker cp morecode-backup.db morecode:/data/backup.db`, then `docker exec -u root morecode chown morecode: /data/backup.db`, then `docker exec morecode morecode restore /data/backup.db --yes` |
| Remove it | `docker rm -f morecode`, then `docker volume rm morecode`, which **deletes your data** |

The image does not update itself. `docker exec morecode morecode doctor` says how submitted code is
kept apart: in a container, each run gets a user of its own.

More on what each package needs, and on how the image keeps submitted code apart, is in
[`docs/architecture/desktop.md`](docs/architecture/desktop.md).

### Updates

The desktop app updates itself. When a newer version exists, a round button appears beside Settings at
the foot of the sidebar: click it to download, and click it again to restart on the new version. Hover
it to read what changed. For an AppImage the new file
replaces the old one, and the `morecode` link keeps working (one run with `--appimage-extract-and-run`
comes back the same way, unpacked, and leaves another ~590 MB in `/tmp`). For a .deb, the system's
password dialog asks to install it. While a run is going, the button waits for it to end.

In **Settings** you choose the channel: **Stable** gets releases only, **Nightly** gets a build of
`develop` each night too (it can break), and you can turn **Look for updates** off, after which
MoreCode never goes online. `MORECODE_UPDATES=off` in the environment turns it off whatever the
Settings say. Without a network the app says nothing. More in
[`docs/architecture/updates.md`](docs/architecture/updates.md).

**0.1.x has no updater**, so if you have 0.1.0 or 0.1.1, install the latest version by hand once as above; from
then on it updates itself. Your data stays where it is. The CLI, the MCP server and the Docker image
do not update themselves.

## Build it from source

You need Rust through [rustup](https://rustup.rs), the Node version in `.nvmrc`, and the bundled
Python and ruff, which `scripts/fetch-runtime.sh` downloads once.
To build the packages:

```sh
npm run package --prefix desktop
./desktop/out/MoreCode-*.AppImage
```

To build the Docker image and run it:

```sh
docker build -t morecode:dev .
docker run -p 127.0.0.1:4400:4400 -v morecode:/data morecode:dev
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CLAUDE.md`](CLAUDE.md) have the rest: running from a
checkout, the checks, and how changes are agreed.

## How it is built

One Rust binary, `morecode`, is the server, the command line and the MCP server. The server holds the
catalog, the judge and your progress; the app, the commands and the tools all call the same HTTP
routes, so they can do the same things. The screens are React, and Electron only draws the window.
Problems, lessons, decks and quizzes are plain files in [packs](packs/), and your
progress is in SQLite. Python and ruff are bundled, so the app never uses your system's Python.

[`docs/plan.md`](docs/plan.md) has the design, and [`docs/architecture/`](docs/architecture/README.md)
one page for each part.

## Licence

[AGPL-3.0-only](LICENSE). Copyright (c) 2026 Mouhcine Toumi.

The problems build on the work of others, with thanks:
[NeetCode](https://github.com/neetcode-gh/leetcode) (MIT) for the hints, solution articles, reference
solutions and lists, [openleetcode](https://github.com/mbucko/openleetcode) (MIT) for statements and
test cases, and [LeetCodeDataset](https://huggingface.co/datasets/newfacade/LeetCodeDataset)
(Apache-2.0) for test inputs. Each pack's `NOTICE` says what came from where:
[starter](packs/starter/NOTICE), [neetcode-150](packs/neetcode-150/NOTICE). The System design,
Data engineering and Machine learning packs are original material under the same licence. MoreCode is not affiliated with
NeetCode or LeetCode.
