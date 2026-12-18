# Catalog

`morecode-core::catalog`: loads the packs, indexes them, and answers search and filter queries. It
also lists the packs' [wiki pages](#the-wiki).

## Decisions

- **D3.** Problems are plain files in packs (`packs/<pack>/problems/<slug>/`). The index tables are
  rebuilt from them and hold nothing that cannot be recreated.
- **D9.** Wave 1 ships an 18-problem starter pack; the bulk import waits for wave 2.

## The catalog

Module `morecode_core::catalog`. It uses `morecode_judge::pack` to read packs (nothing is run) and
the [store](core.md#the-store) for the index and the user's progress. It has no entry of its own in
`docs/parity.json`: the features built on it do.

### Where packs come from

`PackDirs { bundled, user }` names the directories; `PackDirs::resolve(&data_dir)` fills it for a
real process and tests build their own.

- **Bundled packs** are every directory under one packs directory, found like the bundled runtime:
  `$MORECODE_PACKS` if set (strict: a value with no `starter/pack.toml` is an error; empty counts as
  unset), else `packs/` next to the binary, else, in a debug build only, `packs/` of the checkout.
  A place counts only if it holds `starter/pack.toml`. The AppImage, the .deb and the Docker image
  ship all of the checkout's `packs/`.
- **User packs** are every directory under `<data dir>/packs/` (`packs/local/`, …). The directory
  need not exist.

In both, hidden entries and plain files are ignored.

### What loads

- Packs load in this order: `starter`, the other bundled packs by directory name, then user packs
  by directory name.
- An invalid problem is left out; the rest of its pack loads. A pack with an unusable `pack.toml`
  or no readable `problems/` is left out whole.
- Of a **bundled** pack's problems, only what the index needs is read and checked:
  `meta.toml`, `problem.md`, `hints.md` and `solution.md` (`pack::load_index`), so that
  [start-up](#start-up) does not grow with the cases. Their code, checker, images and cases are read
  when the problem is used; one that is wrong there is listed, and using it is
  `CatalogError::Unloadable`. CI validates the bundled packs in full (`morecode-judge`'s
  `starter_pack` and `content_packs` tests), and `morecode pack check` does it for any pack.
- A **user** pack is read and checked in full, so that what the user broke is reported at the load.
- A slug is unique across packs, because progress is kept by slug. The first pack to have it wins,
  so `starter` always does; the other problem is skipped.
- The name `starter` is reserved: any other pack that takes it is skipped whole.
- Everything left out is in `Catalog::diagnostics()`: the pack's directory, the path inside it and
  the reason; so is every [wiki reference](#the-wiki) to what no pack has. None of it is an error;
  only the store can make `load` or `reload` fail.

### Reload and the index

`Catalog::reload` hashes what a load reads of each pack: `pack.toml` and the `problems/`, `wiki/`,
`sets/` and `roadmaps/` trees (hidden entries apart); of a bundled pack's `problems/`, the names
there and each one's four index files. It reads again only the packs that are new or whose hash
changed, and forgets those that are gone. The index
tables are rewritten, in one transaction, only when they differ from what the packs now give, so a
database whose index was dropped is filled again too, and so is one an older version wrote with the
topics sorted. Each row's `hash` is of that problem's files as far as its pack's load reads them.
Nothing watches the disk: whoever changes a pack calls `reload`. Progress, history and stars are
kept for a problem that disappears.

### Start-up

The server loads the catalog before it answers, and the plan's budget for a cold start of the app,
to the problem list on screen, is 1.5 s. Release builds, medians, on a 2015 desktop (i7-6700, SATA
SSD), with a new data directory; a second start differs by under 60 ms. "Every case" is the load
before bundled packs were read as an index:

| Problems | `serve` until it answers: every case | index | App until the list shows: every case | index |
|---|---|---|---|---|
| 152 (the bundled packs) | 901 ms | 106 ms | 1364 ms | 583 ms |
| 300 | 1640 ms | 127 ms | 2116 ms | 578 ms |
| 500 | | 164 ms | | |

The 300 and 500 are the bundled problems and renamed copies of them.
`tests/catalog_load_performance.rs` holds the load of 500 generated bundled problems under 250 ms in
a release build (about 50 ms on that desktop; reading every case takes about 0.9 s), which CI runs.
It writes its fixture out before the clock starts and keeps its store on a memory file system, so
the budget covers the load, never the disk's writeback of the 10,000 files written just before it.

### The wiki

A pack may have [wiki pages](content.md#wiki-pages), `wiki/<slug>.md`: notes on a topic or a
pattern. `src/catalog/wiki.rs` lists them and resolves what they name.

- **A page slug is unique across packs**, like a problem slug (the two are separate names): the
  first pack to have it wins, and the other page is skipped with a diagnostic.
- **References are resolved after every pack has loaded**, so a page may name a problem or link to a
  page of another pack. A name in a page's `problems` that no pack has is left out of the page, and
  a `wiki:<slug>` link to no page (in a page, or in a problem's `problem.md`, `hints.md` or
  `solution.md`) stays in the Markdown as written. Both are diagnostics, and nothing else: the page
  and the problem are listed all the same.
- **`Catalog::wiki(&store, text)`** is the index: each page's slug, pack, title, topics and, on an
  [overview](content.md#wiki-pages), its topic in one line. `text` filters by the same rules as the
  problem search's `text` ([below](#search)), over the page's topic and title together, so a topic's
  name finds all its pages; a property test holds the two to the same answers.
- **The index's order** is the order to read the pages in, and the same in the app, the API, the CLI
  and MCP. It is worked out after every pack has loaded, so it does not matter which pack has what:
  1. the pages about no topic;
  2. the topics of the [roadmaps](#roadmaps), in the order the roadmaps are listed, a topic counting
     in the first that has it. A roadmap's topics come in its file's order, which the roadmap's
     check holds to be one where each is after those it builds on (`Roadmap::reading_order`, which
     also puts a topic after its prerequisites, is that order for a roadmap that passes). This is
     one line through the graph, where `Catalog::roadmap` gives it by layer, and for the first
     roadmap it is [the learning path](#the-learning-path)'s;
  3. the topics in no roadmap, by name ignoring case. Without any roadmap that is all of them.

  Within a topic, its overview, then the other pages that belong to it: pack by pack in load order, and in a pack by `order`, those without one after, then by
  title ignoring case and slug. A pack's `order` so never moves a page in among another pack's.
- **A topic has one overview**: the first pack's, then the first slug's. Another is a diagnostic and
  is listed as an ordinary page without an `order`. A topic may have none (a pack made for 0.2.0).
- **`Catalog::wiki_page(&store, slug)`** is one page: those, its Markdown, the problems it names
  with the user's progress (in the order written) and its backlinks, the other pages that link to
  it, and `previous` and `next`, its neighbours among the pages of the topic it belongs to (or
  among those about no topic). It reads the page's file at the time of the call, as `get` does a problem's; a page that no
  longer loads is `CatalogError::UnloadablePage`. Its `visuals` has each
  [visual](content.md#visuals) the Markdown shows, by the path as written, or why it cannot be
  shown: a wrong visual never takes the page away. The problems, the backlinks, the
  neighbours and which page is the overview follow the last load.
- **A problem's `wiki`** (in `ProblemDetail`) is the pages whose `topics` include one of the
  problem's, named exactly, or whose `problems` name it: those that belong to its [main
  topic](content.md#topics) first, starting with the overview, then those that explain it too, then
  the others, each group in the index's order.

### Roadmaps

A pack's [`roadmaps/`](content.md#roadmaps) are topic graphs. The valid ones load with the pack and
are kept in memory; the index holds nothing of them. An id is unique across packs, like a slug: the
first pack to have it wins, and the other is a diagnostic. So is a roadmap that is broken (a cycle,
an unknown prerequisite, a repeated name, …), which is left out while the rest of its pack loads.

`Catalog::roadmaps()` lists them in the order the packs loaded: id, pack, title, description and
the number of topics. `Catalog::roadmap(&store, id)` lays one out, so that every door draws and
prints the same shape:

- Each topic has a `layer`, the length of the longest path to it from a topic with no
  prerequisites, and a `position` in that layer, from 0, in the file's order. Topics come by layer,
  then position; `edges` are (prerequisite, topic) pairs.
- A topic's problems are every loaded problem, of any pack, whose [main topic](content.md#topics) (the
  first of its `topics`) it is, named exactly, in `Sort::Pack` order, with the user's status on each.
  A problem is therefore under one topic at most, and solving it moves one count. One whose main
  topic is not in the roadmap is not on it, whatever its other topics.
- It counts them: `total`, `solved`, `attempted` (submitted, not solved), and `total` and `solved`
  per difficulty. It is `done` when it has at least one problem and all are solved.

The [topic filter](#search) is wider: it finds a problem under any of its topics, so it can list more
than a topic counts here.

Nothing is locked: a topic is open whatever its prerequisites.

### The learning path

`Catalog::path(&store)` (`src/catalog/path.rs`) is the first roadmap the packs have, as a path to
walk: its topics **in the file's order**, which the roadmap's check holds to be an order where none
comes before one it builds on, each with the `group` the file gives it. It answers `GET
/api/path`, `morecode path` and `get_path`. With no roadmap it is empty.

- **A topic** has its `number` (from 1, its place in the file), a `slug` made from its name
  (`Heap / Priority Queue` is `heap-priority-queue`, `Math & Geometry` is `math-and-geometry`; a
  repeat gets `-2`), its `group`, `builds_on` (the topics it comes after, with their number and
  slug), its lesson, its problems and a state.
- **Its lesson** is the wiki pages that belong to it ([the first of their `topics`](content.md#wiki-pages)):
  the overview, then the others by their `order`, the same order the wiki's index has. Each page is
  a part with the day it was marked read ([lesson read marks](core.md#lesson-read-marks)) and its
  read time. A page's read time is its words over 200 a minute, rounded up, at least 1; the lesson's
  is all its words together, the same way (so it is not the sum of its parts' minutes). Words are
  counted at load, as what has a letter or a digit in it in the page's Markdown, code included. **The
  lesson is read when it has a page and every page is marked read.** A topic with no page has no read
  time (0), and is not read.
- **Its problems** are those of [the roadmap's topic view](#roadmaps): every loaded problem whose
  main topic it is, in pack order, with the user's status. A topic with a lesson only (Big-O) has
  none.
- **Its state** (`TopicState::of`) is `done` when the topic has a lesson or a problem, every page is
  read and every problem solved: a topic with no lesson has nothing to read, one with no problem
  nothing to solve, and one with neither is never done. It is `in_progress` when it is not done and
  a page is read or a problem attempted or solved; otherwise `not_started`. A property test holds
  the state to its counts.
- **The current topic** is the first in progress, else the first not started; none when every
  topic is done. Nothing is locked: it is a suggestion, and an earlier topic left not started is
  passed over once a later one is started.
- **`sort=path`** (`Sort::Path`) lists problems in the path's order: topic by topic as the file has
  them, a topic's problems in pack order, and the problems of no topic of the path last, all by a
  stable sort over the search's result ([`Catalog::search`](#search); the store alone gives pack
  order). It is not hidden by [the `blind` setting](#hidden-topics) when asked for, like `pack`.
  The path sends every topic and every problem whatever the setting says, like a search, and each
  problem carries its [`topics_hidden`](#hidden-topics): a door that hides topics leaves a hidden
  problem out of its topic's list, as being listed there names the topic.

### Search

`Catalog::search(&store, &SearchQuery)` returns `ProblemSummary`s: slug, pack, title, difficulty,
topics (in the pack's order, the main one first), status, starred, the best submission's runtime and
[`topics_hidden`](#hidden-topics).
A problem is listed when it passes every filter; an empty set or `None` filters nothing.

| Filter | Passes when |
|---|---|
| `text` | the title contains it, ignoring case; or the slug does; or every word of it starts a word of the title, ignoring case and accents (FTS5). Surrounding white space is ignored |
| `difficulties` | the problem has any of them |
| `topics` | the problem has at least one of them, its main topic or another, named exactly |
| `statuses` | its status is any of them; `Todo` is "not started", including problems with no progress row |
| `starred` | `Some(true)`: starred; `Some(false)`: not starred |
| `set` | the problem is in the [set](#sets) of that id; a set with no problem lists nothing, and an unknown id is `CatalogError::UnknownSet` |

The app's [Practice screen](ui.md#practice) filters in the page by these same rules
(`ui/src/screens/problems/filters.ts`), so a change here is made there too, and so is one to the
`Easiest` order.

`sort` is `Pack` (the default: by pack name, then the pack's order), `Title` (ignoring case, by code
point), `Difficulty` (Easy, Medium, Hard), `Set` (the order of the `set` filter, else pack order),
`Path` (the [learning path's](#the-learning-path) order) or `Easiest` (by difficulty, then title ignoring case, then slug); ties keep pack order, which `Easiest`
never depends on. It is one SQL statement, sorted afterwards for `Set` (a pack's set is not in
the database), and in pack order it reads an index and sorts nothing. A test holds
the median search over 1,000 problems under 5 ms in a release build (0.2 to 1.1 ms on a laptop),
which CI runs. In a debug build, decoding the rows is several times slower (listing all 1,000
takes about 6 ms), so the same test only guards against a query that stops using its indexes, with
a 25 ms budget; the workspace compiles SQLite optimised in the dev profile too.

`Catalog::pick(&store, &query, choose)` is one problem of those a search finds that is not solved, or
`None`. `choose` is given how many there are and answers which one, so the caller brings the
randomness and the property test reaches every one of them.

### Hidden topics

With the setting `blind` on (off by default), a problem's topics are hidden until it is solved.
**`HiddenTopics` in `store/blind.rs` is the one place that decides it**, from the setting, the
problem's status and whether it is due for [review](core.md#reviews): a due problem counts as not
solved until it is accepted again. A new case is added there and nowhere else. It is sent as `topics_hidden` with every
`ProblemSummary` and `ProblemDetail`.

`topics` is sent all the same: what to draw is each door's job, and each can show them when asked. A
door that hides them also has to hide what gives them away: a tooltip or an accessible name, a set's
sections, its wiki pages, and **the order**, as a pack and a set group their problems by topic. So
while the setting is on, every list is `Easiest` first unless another order is asked for.

### Sets

Lists of problems: the ones packs ship ([`sets/<id>.toml`](content.md#setsidtoml)), which are
read-only, and the user's own, which are in the [store](core.md#tables).

**A pack's sets** load with their pack and are resolved after every pack has, so one may name
problems of several. `Catalog::pack_sets()` lists them in the packs' load order, then by id;
`Catalog::pack_set(id)` finds one. An id is unique across packs: the first pack to have it wins. A
slug no pack has is left out. Both are diagnostics, never errors; a section left empty stays.

**`morecode_core::sets`** is what the doors use, over both kinds:

| Function | What |
|---|---|
| `list` | every set with its counts: the packs', then the user's, oldest first |
| `view` | one set: its sections in order, each problem with its title, difficulty, status, star and `position`; the counts (total, solved, attempted, and total and solved per difficulty) |
| `create`, `update`, `delete` | a set of the user's; `update` renames, describes or both |
| `add`, `remove`, `move_to` | its problems: add appends (one it holds stays put), move takes the new position from 0, past the end being the end |

- A user's set is `my-<number>`, a form [no pack may use](content.md#setsidtoml), so the two kinds
  never collide, whatever pack is added later. A number is never given twice.
- Writing to a pack's set is `SetError::ReadOnly`, here, so every door refuses it with one message.
- A user's set keeps a problem that leaves its pack, as progress does: `view` lists it under
  `missing` with its position, leaves it out of the counts, and it can be removed or moved. A
  problem that comes back is listed again. Adding needs a problem some pack has now.
- A title is trimmed, on one line and not empty.

`tests/sets.rs` covers both kinds, with a property test holding the user's sets to a model list
under any adds, removes and moves.

### Reading a problem

`Catalog::get(&store, slug)` returns a `ProblemDetail`: the summary, signature (with a design problem's
methods or a round trip's decoding method), checker, limits,
video link, statement, hints, solution, starter code, the examples (the cases `meta.toml` names,
else the first three) and the [images](content.md#images) the Markdown shows. `Catalog::problem(slug)` returns the whole `pack::Problem`, with the reference
solution, `check.py` and every case, for the judge. Both give `None` for an unknown slug, and both
read the files at the time of the call (the catalog keeps no problem text in memory), so an edit
shows before the next reload, and a problem that does not load (its files changed, or it is a
bundled one with something wrong that the [index load](#what-loads) does not read) is
`CatalogError::Unloadable`.

### A new problem

`create_problem(user_packs, &NewProblem)` writes a small valid problem (add up a list) to
`<data dir>/packs/local/problems/<slug>/`, creating the `local` pack if needed, for the user to edit.
The files are written aside under a hidden name and renamed into place, so a failure leaves nothing.
It refuses a slug over 80 characters or that is not a slug, an empty title or topic, a repeated
topic, and a directory that exists; whether another pack has the slug is the caller's check
(`Catalog::contains`), as is the `reload` that lists it.
