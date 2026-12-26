# The plan

The agreed design, wave by wave. The visual version, with the mock of every screen, the architecture
and judge diagrams and the data layout, is the plan artifact linked from `AGENTS.md`.

## Decisions (agreed 2026-12-10)

| ID | Decision |
|---|---|
| D1 | One Rust binary, `morecode`, with three modes: `serve`, `cli`, `mcp`. The CLI and MCP are thin clients of the same HTTP routes as the UI, so parity holds by construction and one queue owns the worker limit. They start `serve` in the background when it is not running. |
| D2 | Electron spawns `morecode serve`, waits for it to be healthy, and loads the UI through a `morecode://` protocol. The same server serves the same UI to a browser: that is the Docker build. |
| D3 | Problems are plain files in packs (`packs/<pack>/problems/<slug>/`). Progress, history, drafts, stars, custom cases and settings live in SQLite (`morecode.db`, WAL). The index tables rebuild from the packs; the user tables get versioned migrations and a daily backup copy. |
| D4 | Bundle CPython 3.12 (python-build-standalone) and ruff, pinned with checksums. Never depend on the host's Python. |
| D5 | CodeMirror 6 for the editor. ruff gives diagnostics, formatting and quick fixes. |
| D6 | Sandbox: bubblewrap (new user, PID and network namespaces; read-only system; only `/box` writable), cgroup v2 limits delegated with `systemd-run --user --scope`, and rlimits. Detected at start-up; falls back to rlimits with a visible warning. In Docker the container is the sandbox and each run gets its own uid. |
| D7 | A Submit runs the problem's reference solution beside the user's and compares CPU time and memory, so how fast the machine is cancels out. A correct solution that takes over 50 times the CPU time, or 100 MB more memory, is not accepted: it works, but is too slow or uses too much memory. (Until 0.3.0 a time limit came from a calibration of the machine, which let slow solutions through on small cases, #300.) |
| D8 | Workers and a memory budget are a scheduler admission rule: a run starts only when a worker and its memory are free; a problem that needs more memory takes several slots. The server works both out from what the machine has (in Docker, the container's limits), and a Submit runs alone. (Until 0.3.0 both were settings, which never made a solution faster, #301.) |
| D9 | Wave 1 uses an 18-problem starter pack chosen to exercise every case format and checker. Tests from openleetcode, hints, articles and reference solutions from NeetCode, statements rewritten in our own words. The bulk import waits for wave 2. |
| D10 | UI in React, TypeScript and Vite, with AnyDag's theme format (`themes/<name>/theme.json`) and its Paper and Paper dark themes. Inter and Fira Code. Icons are Lucide at 1.8 stroke. |
| D11 | Wave 1 includes hints, the solution article, the timer, stars, and the submissions history as a tab on the problem page. |
| D12 | The Docker image runs `morecode serve` and serves the app to a browser on port 4400. |
| D13 | (2026-12-11) The desktop app updates itself from this repository's GitHub releases, through electron-updater with each file's sha512 checked: on by default, at start-up and every few hours, silent without a network, with a Settings toggle that stops it ever going online. It is the one exception to "nothing at run time needs the network". The AppImage replaces itself; the .deb installs through `pkexec`. Two channels: Stable, and Nightly (nightly prereleases of `develop` and release candidates too). Never a downgrade, never during a run. The server, the CLI, MCP and Docker do not update themselves. See [`architecture/updates.md`](architecture/updates.md). |

## The MVP redesign (agreed 2026-12-17)

Version 0.5.0 narrows the app to one loop: **learn a topic, solve its problems, come back to review
them**. The screens follow a redesign from a friend, the high-fidelity boards of "MoreCode MVP
low-fi wireframes" (the compact Home, Review queue, Problems, Learning path, Topic lesson, Solve
workspace, After submit, Settings; not its old Home high-fidelity board). The plan page, with each
screen as designed and as built and the picks below, is
https://claude.ai/artifact/Fn2NMLU4RdqKLJ4i5Rwn6i.

| ID | Decision |
|---|---|
| M1 | The design's palette becomes the light theme (white page, warm beige chrome `#F3EEE7`, deep green `#17694A` for the one main action, blue `#2563EB` for progress, amber for the streak and stars), with a dark theme drawn to match. Two theme keys are added, `action` and `callout`. Inter stays; code stays in Fira Code (D10). |
| M2 | A sidebar replaces the top bar: Search problems, Home, Review, Problems, Learn, the learning path, and Settings at the bottom. It folds to icons when the window is narrow, as the window must never scroll. |
| M3 | The sidebar's learning path shows eight topics around the current one (two done ones before it), and "See all". |
| M4 | Reviews come back on day 1, 3, 7 and 30, then the problem is mastered. A miss (today's struggle rule) starts it again at day 1. |
| M5 | Your own problem lists are cut, with their routes, commands and tools. Blind 75 and NeetCode 150 stay, as a Set filter on Problems. |
| M6 | The Progress tab is removed; solved per topic and the streak are on Today and Learn. The stats route stays for the CLI and MCP. |
| M7 | Today shows the last year as an activity map, a square a day, with the best streak. (Changed 2026-12-24, #623: 0.5.0 had this week's seven days in place of the first 16-week heat map, which was missed.) |
| M8 | A topic's lesson is the wiki's topic page, with its pattern pages as parts; no content is rewritten. |
| M9 | The learning path is in seven groups, written in the pack: Foundations, Core patterns, Data structures, Search and graphs, Ranges and choices, Dynamic programming, Extras. The pack's order of topics is the path; the Roadmap graph is removed. |
| M10 | A topic is Done when its lesson is read and every problem is solved, In progress as soon as either has started. |
| M11 | Search problems in the sidebar opens a jump box (Ctrl K from anywhere): type a name, Enter opens it. |
| M12 | Problems is one list in path order that scrolls in its pane; no pages. |
| M13 | No streak card after a submit. |
| M14 | Settings has the design's sections (Appearance, Your progress, About), Updates (D13), and the rest under Advanced. |
| M15 | Settings gets Reset all progress, with a backup taken first: a route, a CLI command and an MCP tool. |
| M16 | Cards (#356) and case studies (#357) are parked until 0.5.0 ships. |
| M17 | The redesign lands on `develop` one PR at a time and is released whole as 0.5.0. |

Stars (favorites) are kept. Out of the MVP: your own lists, the Roadmap graph, the full Settings
page, charts, email or push reminders.

## The UI baseline (agreed 2026-12-18)

Before new content and features, version 0.6.0 settles the screens 0.5.0 shipped: it takes out
what the layouts before the redesign left behind, and what each screen repeats from another. The
audit, with every fix shown before and after on the running app, is
https://claude.ai/artifact/6BdP5rDkpJHio8W6g4Mkjv. Decisions B12 to B14 came after it, shown the same
way: https://claude.ai/artifact/JttgsvWad2DWFYzujCVDYS.

| ID | Decision |
|---|---|
| B1 | Problems in the sidebar always opens the list, as it was left (set, filters, scroll). No sidebar item goes "one level up" or back to a problem. |
| B2 | A problem left half done is easy to find again without a sidebar item of its own: its row on the list has an Open mark, it comes first in Ctrl K, and Today's Pick up offers "Continue <title>" with its kept draft and the time on its clock. |
| B3 | A problem has one back, in its bar, named after where it was opened from: "‹ Fixed window · lesson", "‹ Review", or "‹ Problems". The row under the bar is only for an order (the arrows and "3 of 6" of a set or the review queue). After Accepted, the second button is that same back, not Back to Today. |
| B4 | "Stuck? Reread" opens the Lesson tab at the part it names; the problem's Related reading is cut. Links write `/learn/…` addresses, not `/wiki/…`. |
| B5 | A lesson part ends with "Next: <part> →"; the last part ends with Read and "Next topic: <topic> →". Read is offered on the last part only. |
| B6 | Cut, as each is shown elsewhere: Today's Progress by topic; Today's due table down to the titles, their topic and Review; Review's Coming up, and How it works folded once a first review is done; Learn's status chip; the lesson's facts table, as one line under the title; the `{ }` tile, for the topic's own drawing; the Settings panel from the sidebar (the sidebar opens the page; the panel stays in the problem's bar) and its Code row; Problems' second count. |
| B7 | One word for each thing: Today (the sidebar said Home); Learn for the topics screen's title; System, Paper, Paper dark for the theme, in that order, in the panel and on the page; "3 due today · 11 in review" before the streak's "One review today keeps it". Today's line now says "6 due · about 116 min", without "in review" (C12). |
| B8 | The timer starts on the first change to the code, with a setting to turn that off. The play button stays. |
| B9 | Ctrl K finds lessons and their parts too, under Lessons, above Problems. |
| B10 | The logo is the mark alone, ink frame and accent dot, with no tile, in the sidebar and in the problem's bar: the app icon's drawing. |
| B11 | Small faults: one primary button on Today; a first start says "Start here" with "Read <topic>"; Hide topics sits under Appearance on the Settings page; the code left from the Practice tab, kept places' versions 1 and 2, `?from=progress`, the `#/home` and `#/practice` redirects and the mock's roadmap are removed. |
| B12 | The sidebar has no learning path: Search, Today, Review, Problems, Learn, and Settings at its foot. It names places only, so only one item is ever lit, and it fits any window height with Settings in view. Replaces M3. |
| B13 | Topics have no numbers, as a learner may start with any one. They keep the roadmap's order, easiest first, as a suggestion: Learn says "20 topics, easiest first. Start with any one: …", a lesson says "builds on <topic>" and its breadcrumb "Learn", Problems says "by topic, easiest first", and no screen says "4 of 20" or "Topic 4 of 20". Topics are not re-sorted by their problems' difficulty, which would put a topic before the ones it builds on. |
| B14 | The current topic is the topic in progress that was worked on last (a submission, a lesson part read or a draft saved), else the first one not started. Learn marks it with a Continue pill; Today's Pick up follows it. |

## System design (agreed 2026-12-18)

Version 0.7.0 adds system design as a second subject. It is learned like algorithms, from topics and
lessons, and practised with flashcards and quizzes. The rounds of mock-ups led to direction B, a
section of the sidebar per subject. The plan, with the screens, the layers and the order of the
work, is https://claude.ai/artifact/BQjA1HZsePWbvpGci9cNDz. The screens are written out in
[`design/mvp.md`](design/mvp.md), "System design". The system design content is not part of this
work: a sample pack drives the build and the tests, and the real pack comes last (S16).

| ID | Decision |
|---|---|
| S1 | The sidebar has a section per subject. Search, Today and Review on top, then "Algorithms" (Problems, Learn) and "System design" (Cards & quizzes, Learn), Settings at its foot. A section's label folds it to its name and what is due in it ("2 decks due"), and the fold is remembered. In the rail a label is a short line. A third subject is a third section. Replaced by C9. |
| S2 | A subject comes from its packs: `pack.toml` names its `subject`, and the packs we ship are `algorithms`. A section shows only when a pack of its subject is installed, so without a system design pack the app is as it was. |
| S3 | Inside System design, Cards & quizzes comes before Learn, as Problems comes before Learn. Replaced by C9. |
| S4 | A section's places say their section in a small label over the title ("System design", then "Learn"); the titles stay Problems, Learn and Cards & quizzes. Replaced by C9. |
| S5 | System design's Learn and lessons are the algorithms screens: groups, easiest first, plain dots, Continue on the current topic (B13, B14). Where Algorithms says "2 of 6 solved", it says "6 of 14 known". |
| S6 | A system design topic is Done when its lesson is read and every card is known, In progress as soon as either has started (as M10). A quiz never holds a topic back. |
| S7 | A flashcard shows its question, then its answer, then **I got it wrong** and **I got it right** (keys 1 and 2). A wrong card comes back before the session ends and starts its days again; a right one comes back on day 1, 3, 7 and 30, as problems do (M4). A card is known while its last answer was right. |
| S8 | A quiz is multiple-choice questions, each checked at once with why and a link to the lesson part. The best score is kept; 8 of 10 or more passes. Quizzes do not come back in Review. |
| S9 | Cards & quizzes is the counterpart of Problems: one row per topic, tabs Flashcards and Quizzes, and "Study the N due", the section's own review. Its tabs are replaced by C4. |
| S10 | A card session or a quiz opens full screen like a problem, with the problem's bar: one back named after where it was opened from (B3), its name and pills, and a counter where Run and Submit are. Its pills are dropped, and its counter made the score, by C7. |
| S11 | Today and Review hold both subjects in one queue. A deck with due cards is one row ("Caching · System design · 3 cards") between the problems. On Review, a group per subject replaces "between the problems" and the pill (C2), and on Today too (C12). |
| S12 | The Review badge counts the queue's rows: a deck with due cards counts once. |
| S13 | Today's Pick up has one card per section with something half done; its line of numbers adds "32 of 160 cards known". |
| S14 | A lesson's parts are a contents list beside the text, in both sections: "In this lesson", a tick on each part read, the open one marked, "2 of 4 read", in view while the page scrolls. Under about 1250 px of window, and in a problem's Lesson tab, it is a row of underlined tabs with the same ticks. Replaces the row of part buttons (M8). The narrow form is replaced by P1. |
| S15 | Ctrl K finds both sections, each result labelled with its section. Lessons may link across sections where the content wants to. |
| S16 | The content is not part of this work. A sample pack outside `packs/`, loaded only by a debug build, gives a few topics with lessons, decks and a quiz for the build and the tests. The real system design pack is added last, and 0.7.0 is released with it. |

Cards for algorithms topics are allowed by the format but none are written. Case studies (#357) are
system design topics, so they are content. Cards (#356) is replaced by this plan's issues.

## The polish round (agreed 2026-12-19)

Version 0.8.0 fixes seven small things the user found after 0.7.0. Each was chosen from screenshots
of the app with the change drawn in, at https://claude.ai/artifact/8eznjafL1tTaqRknkX928k. The
pictures are also on the branch `assets/polish-0.8`. Issues #477 to #483, milestone 0.8.0.

| ID | Decision |
|---|---|
| P1 | A lesson's parts are never a row of tabs. From 1000 px of window (was 1250) they are the contents beside the text (S14). Under it, and in a problem's Lesson tab, they are the same "In this lesson" list folded to one line under the facts ("In this lesson · 2. Networking · 1 of 11 read"), opening to every part numbered in two columns (#477). |
| P2 | No icon over a lesson's title. A topic with no drawing of its own shows no icon anywhere, and the "open frame" fallback, which looked like the logo, is gone. Topics with a drawing keep it on Today's card and in a problem's pills (#478). |
| P3 | A key is shown once, on the button it presses: Space on Show answer, 1 and 2 on the two answers, Enter on Check and Next. The hint lines under the card and the quiz go (#479). |
| P4 | The done dot's tick is drawn at the dot's full size on a 16-unit grid, so it is centred and sharp at every text size (#480). |
| P5 | A deck on Cards & quizzes folds open into its lesson parts, each with its counts and its own Study. Every lesson part ends with "Practice this part": its cards, and its quiz when one belongs to it. Today and Review still show one row per deck. Route, CLI and MCP (#481). A part's own Study is replaced by its row, which has its quiz too, by C4. The last part's "Practice this topic" is replaced in System design by C11. |
| P6 | Updates live in one round button beside Settings at the foot of the sidebar, as T3 Code has it: click to download, a ring while it does, click to restart. Hovering shows the release's notes (a nightly's: its commits). Downloading waits for the click; the timed checks stay. Settings › Updates has Check now and the rest. (Changed 2026-12-24, #622: #482 had a card over Settings, with "Up to date · Check".) |
| P7 | Settings › Appearance has a primary colour: green (the default), blue (the logo's), purple, rose or graphite, each with a light and a dark shade in the theme files. The done dots follow it; the success colours stay green. Route, CLI and MCP (#483). |

## The consistency round (agreed 2026-12-22)

Version 0.9.0 brings the screens back in line before data engineering and machine learning content
arrive. System design put one long topic, decks and quizzes on screens drawn for twenty short topics
and 150 problems, and a third and a fourth subject would repeat what went wrong. Each of the twelve
changes was chosen from the app as it is beside the app with the change drawn in, at
https://claude.ai/artifact/4bfwKCBBTUURJgv7ZDASzD. The pictures are also on the branch
`assets/consistency-0.9`. The eight rules behind the changes are in
[`design/mvp.md`](design/mvp.md), "Rules for every screen". Issues #495 to #506, milestone 0.9.0.

| ID | Decision |
|---|---|
| C1 | In a list the name is the last thing to shrink. From 760 px of list width, columns leave in a set order before the name loses a character (on Review: If you pass, Last done, then Difficulty), and a name that still does not fit wraps onto a second line. Under 760 px a row is two lines, the name and then its facts in muted 13 px, with no column headers. Review, Problems, Cards & quizzes and Today's due list (#495). |
| C2 | Review's Due today is a group per subject under Learn's label ("Algorithms · 5 problems", "System design · 1 deck"), each with columns that fit its rows: a deck has Due, Known (Learn's bar, "12 of 50") and Last studied. The subject pill goes, as the label says it, and so does "If you pass", which the step's tooltip says. A new subject is a new group. Changes S11's "between the problems" (#496). |
| C3 | A row has no button. The whole row is the link, a chevron at its right marks it, and the row under the pointer fills, as rows on Problems and Learn behave. Take, Retake, Study, Again, Start and Review leave the rows of Cards & quizzes, Today, Review and a lesson's practice. A screen's one primary button stays (#497). |
| C4 | Cards & quizzes is one list with no tabs. A topic folds open into its parts (P5), and a part's row has its cards known, with Learn's bar, and its quiz: a tick and the best score, or an empty dot. The Group, Cards and Questions columns and the "passed" pill go. The line under the title is "12 of 50 cards known · 2 of 10 quizzes passed". Changes S9's tabs (#498). |
| C5 | A lesson part is titled with the part ("Caching"). The breadcrumb carries the topic, and the facts are the part's own: "Part 6 of 11 · 6 min read · 0 of 5 cards known". The overview keeps the topic's title and totals, and leaves its group out of the line where the group has the topic's own name (#499). |
| C6 | On Learn, a topic whose parts have cards or a quiz of their own folds open into them, as a deck does: a chevron, an indent, "11 parts", and each part with its tick, its minutes and its cards. Continue marks the next unread part, and the counter counts parts ("6 of 11 parts read"). One topic is "1 topic", and a group that holds one topic of its own name draws no label. Algorithms' Learn does not change. Changes S5 (#500). |
| C7 | A card session and a quiz say the count once, by the progress line. The bar's counter is the score ("1 right so far"), the subject and topic pills go, as the back says where the session came from, and the page is white. The bar is C10's: the mark alone, Settings as its icon. Changes S10's pills (#501). |
| C8 | A list's header is the title with its count beside it ("Problems", then "152 problems · 48 solved"), and one row of filters down to 1000 px of window. A select shows its own name (Set, Topic, Difficulty, Status) until a value is chosen, and Starred only is a star that toggles. "by topic, easiest first" leaves the count lines, and every page of the sidebar starts 28 px from the top, where it started 44. Changes B13's wording on Problems (#502). |
| C9 | The sidebar has one row per subject: Search, Today and Review, then Algorithms, System design and every other subject installed, and Settings at its foot. A subject's row opens its page, titled with the subject, with its places as tabs in Review's style (Learn, then Problems or Cards & quizzes), each with its count. The row opens the tab that was open last. The section's name over a title goes. Addresses do not change. Replaces S1, S3 and S4, and changes B7, B12 and C8: Learn, Problems and Cards & quizzes have no title of their own, and Problems' count is the first line under the tabs (#503). |
| C10 | The problem's bar shows the mark alone (B10 said so, and the bar still wrote MoreCode). Reset and Settings are icons with their names as tooltips; Run keeps its icon and its word, Submit its word. The problem's name is cut only when the bar has no room left (#504). |
| C11 | The last part of a lesson ends with "Practice this part", then "The whole topic" in two rows: its flashcards and its quizzes ("2 of 10 passed"), each opening Cards & quizzes at the topic. It no longer lists every quiz a second time. Algorithms keeps its list of problems there. Changes P5's "Practice this topic" (#505). |
| C12 | Today says what is due once: "6 due · about 116 min" in the line of numbers, and "Start review · 6" on the button, as on Review. The count beside "Due for review", View queue, "48 in review" and "0 mastered" go. The due list is grouped by subject as on Review (C2), so a deck has no pill, and its count follows its name ("15 cards due") (#506). |

## Data engineering (agreed 2026-12-25)

Version 0.10.0 adds data engineering as a third subject: seven topics, 43 lessons in pictures, 215
cards and 43 quizzes. The plan, the rules of every content issue and the order of the work are in
[#629](https://github.com/timscave/morecode/issues/629). The lessons, with their slugs and orders, are
in [`architecture/content.md`](architecture/content.md), "The Data engineering pack".

| ID | Decision |
|---|---|
| E1 | The subject has the form of System design: topics with an overview and lessons in pictures, each with five cards and a quiz of five questions. Its topics are Foundations, Data modeling, Pipelines, Batch processing, Streaming, Quality and operations, and Case studies, in that order. |
| E2 | Everything ships together in 0.10.0. Nightlies get each topic as it lands. |
| E3 | SQL and PySpark come later, as lessons and as exercises the judge can run. This round leaves them out, but for a few lines of SQL that show an idea. |
| E4 | Left out for good: Hadoop hardware and data centres, NiFi, team organisation and model training. |
| E5 | A lesson works without knowing a product. Products are named as examples, and what one does is checked in its official documentation. |
| E6 | What System design teaches already (sharding, indexing, replication, CAP) is linked to, not taught again. |
| E7 | A data case study has six headings of its own: Requirements, Sources and scale, Data model, Pipeline design, Quality and operations, Deep dives, the last of which ends with "The whole design". |

## Machine learning (agreed 2026-12-26)

Version 0.11.0 adds machine learning as a fourth subject: seven topics, 49 lessons in pictures, 245
cards and 49 quizzes. It covers the two interviews that carry the name today: models trained on a
company's own data, and applications built on language models. The plan, the rules of every content
issue and the order of the work are in [#652](https://github.com/timscave/morecode/issues/652). The
lessons, with their slugs and orders, are in [`architecture/content.md`](architecture/content.md),
"The Machine learning pack".

| ID | Decision |
|---|---|
| L1 | The subject has the form of System design and Data engineering: topics with an overview and lessons in pictures, each with five cards and a quiz of five questions. Its topics are Foundations, Classical models, Deep learning, Language models, LLM applications, ML in production, and Case studies, in that order. |
| L2 | Everything ships together in 0.11.0. Nightlies get each topic as it lands. |
| L3 | 13 of the 49 lessons are about language models and applications on them: enough to explain how one works, build on it, measure it and defend it, not to train one from nothing. |
| L4 | Exercises that train or fix a model may come later, as problems the judge can run. This round leaves them out, but for a few lines of Python that show an idea. |
| L5 | Left out for good: proofs, the APIs of single frameworks, and voice agents. Left out for now: image generation (GANs, diffusion), reinforcement learning beyond what alignment needs, state space models, object detection in depth, and Gaussian processes. |
| L6 | Two picture kinds are added for it, plots of points and a shaded matrix, and formulas in any Markdown the app draws (#654, #655, #656). A picture of an algorithm runs the algorithm, with a fixed seed. |
| L7 | A formula comes after its picture, with each letter in words, and at most two are outside "More detail". Letters mean the same on every page: `x` a feature, `y` a label, `ŷ` a prediction, `w` a weight, `b` a bias, `η` the learning rate. No mathematics is assumed beyond school. |
| L8 | A lesson works without knowing a library. scikit-learn, PyTorch and others are named as examples, and what a method or product does is checked in its paper or official documentation. |
| L9 | What System design or Data engineering teaches already (caching, sharding, queues, the feature store, clickstream, data quality) is linked to, not taught again. |
| L10 | A machine learning case study has six headings of its own: Problem framing, Metrics, Data and features, Model, Serving and monitoring, Deep dives, the last of which ends with "The whole design". |

## Repository layout (target)

```
crates/morecode-core    catalog, progress, scheduler, settings, store (SQLite); no HTTP
crates/morecode-judge   harness, codecs, checkers, sandbox, runtime resolution, comparison
crates/morecode-api     axum routes, SSE, token gate, OpenAPI, embedded UI
crates/morecode         the binary: serve | clap CLI | MCP (stdio)
ui/                     React + TypeScript + Vite
desktop/                Electron shell
packs/starter/          the starter pack
themes/                 paper, paper-dark
docs/architecture/      one file per area
docs/parity.json        every feature's route, command and tool
scripts/                checks.sh, fetch-runtime, release helpers
```

## Waves

1. **Solve** (done): the whole solve loop over the starter pack, from the app, the CLI and MCP;
   AppImage, .deb and Docker. Ended with a local test of the script below; no release.
2. **Learn** (done): the roadmap graph, problem sets, wiki, design-problem format, bulk import.
   Ended with a local test of the wave 1 and wave 2 features and the first release, `v0.1.0`.
3. **Update** (done): the desktop app updates itself, on a Stable or Nightly channel (D13),
   and nightly prereleases of `develop`. Ships in `0.2.0`; users of 0.1.x install it by hand once.
4. **MVP redesign** (done, 0.5.0): the learn, solve, review loop above, in the new design.
5. **Author**: the problem editor, generators, pack import and export, the theme editor.
6. **Share**: more languages, self-hosting with accounts, multiplayer, the AnyDag module.

## Wave 1 is done when this passes (it is the end-to-end test)

1. Install the AppImage and open it; no sign-in, no network (the updater, D13, says nothing offline).
2. Filter Medium and Sliding Window, open Longest Substring, and star it.
3. Write a buggy version; ruff flags the unused import.
4. Run: a case fails with output 3 and expected 2. Keep it as a test case.
5. Fix it and Submit: Accepted, every case, with runtime and memory.
6. Quit and reopen: the draft, the star, the history and the solved status are still there.
7. `morecode history longest-substring` shows the same submissions.
8. An agent, through MCP, lists the unsolved Medium problems and submits one.
9. A Submit runs alone: a second one waits in the queue.
10. `docker run` serves the same app in a browser.
