# UI

`ui/`: React screens, themes and the API client. It does not touch the disk or run Python.

## Decisions

- **D5.** CodeMirror 6 is the editor; ruff gives diagnostics, formatting and quick fixes.
- **D10.** React, TypeScript and Vite, with AnyDag's theme format (`themes/<name>/theme.json`) and its
  Paper and Paper dark themes. Inter and Fira Code. Lucide icons at 1.8 stroke.
- **D11.** Wave 1 includes hints, the solution article, the timer, stars, and the submissions history
  as a tab on the problem page.
- No colour literal in `ui/src` outside the theme files: use the `--mc-*` variables.
- Offline: fonts and assets are bundled. Videos are links shown with their title.

## Layout

| Path | What it holds |
|---|---|
| `src/main.tsx` | Fonts, styles, the first theme, the hash router |
| `src/App.tsx`, `src/routes.tsx` | The providers and the route table |
| `src/addresses.ts` | The [addresses](#addresses) of the places, the one source for a link to them |
| `src/components/` | [Shared parts](#shared-parts) that several screens draw: the status dot, the review step, the [lists](#lists) and [a row that is a link](#a-row-that-is-a-link) |
| `src/shell/` | The [sidebar](#the-sidebar), the problem's bar and its [update button](#the-update-button), the [Settings page](#settings), the [data change](#changing-all-the-data), the [sandbox notice](#the-sandbox-notice), the error boundary, the loading, empty and error states, `useLoad`, and the [desktop bridge](desktop.md#the-bridge) (`desktop.ts`, a copy of the shell's file; `useDesktop()` is `null` without it), and the [text sizes](#text-sizes) |
| `src/screens/` | One file per screen, with a folder beside it for a screen's parts |
| `src/topics/` | A topic's [drawing](#topic-icons), by name; a topic with none gets no icon |
| `src/api/` | The client, the SSE reader, the mock server, the generated `schema.d.ts` |
| `src/theme/` | The theme loader and `ThemeProvider` |
| `codegen/` | The type generator, a package of its own |
| `scripts/` | The colour check, and tests that read files from outside `src/` |

## Shell and screens

The routes are in the URL hash, so one build works from `morecode serve` and from Electron's
`morecode://` without the server knowing any of them, and asset paths are relative.

### Addresses

`src/addresses.ts` names the places, `lessonPath(topic, part?, subject?)` and `learnPath(subject?)`
(a subject's Learn: `/learn` for Algorithms, `/sd/learn` for System design, `/subjects/<id>/learn` for another), `cardsPath(subject)` in the same way, `studyAddress(subject, topic, { all? })`
and `quizAddress(slug)` (the two screens that other screens open), and `routes.tsx` maps
them to screens. A link to a place uses the constant, never the string.

| Address | Screen | Lit in the sidebar |
|---|---|---|
| `#/today` | [Today](#today), where the app opens | Today |
| `#/review` | [Review](#reviews), the problems due, coming up and mastered | Review |
| `#/problems?set=…&text=…&difficulty=…&topic=…&status=solved\|unsolved&starred=true` | [Problems](#problems), the list, on [Algorithms' page](#a-subjects-page) | Algorithms |
| `#/problems/<slug>?set=…` or `?from=…` | [a problem](#a-problem) | none: a problem has [its own bar](#the-sidebar) |
| `#/learn` | [Learn](#learn), the learning path, on [Algorithms' page](#a-subjects-page) | Algorithms |
| `#/learn/<topic>`, `#/learn/<topic>/<part>` | [a lesson](#a-lesson), at its overview or at another part | Algorithms |
| `#/sd/learn` | [Learn](#learn) of System design, the same screen fed `GET /api/path?subject=system-design`, on [its page](#a-subjects-page) | System design |
| `#/sd/learn/<topic>`, `#/sd/learn/<topic>/<part>` | [a lesson](#a-lesson) of System design | System design |
| `#/cards` | [Cards & quizzes](#cards--quizzes) of System design: its decks and quizzes, on [its page](#a-subjects-page); with `?topic=<slug>`, opened at that topic (`cardsAt`) | System design |
| `#/subjects/<subject>/learn`, `#/subjects/<subject>/learn/<topic>/<part>`, `#/subjects/<subject>/cards` | the same three of any other subject a pack teaches, by its id | that subject |
| `#/study/<subject>/<topic>`, with `?all=1` for every card and `?part=<slug>` (P5) for one lesson part's; `#/study/<subject>`, every due card of the subject; `#/quiz/<slug>` | a card session and a quiz, full screen (`studyAddress`, `studyDueAddress`, `quizAddress` in `addresses.ts`); opened from Cards & quizzes with `?from=cards`, from a lesson with `?from=wiki&page=<part>`, from a deck row of Today or Review with `?from=review` | none |
| `#/wiki/<slug>#section` | the lesson or part that shows the page ([`learn/redirects.tsx`](#a-lesson)), or the page alone when no lesson does | Algorithms |
| `#/settings`, `#/settings?section=agents\|machine\|practice\|text\|timer\|blind` | the [Settings page](#settings), with Advanced open at that part (`blind`: the Hide topics switch, in Appearance) | Settings, at the foot |
| `#/` | [`StartPlace`](#where-you-left-off), which goes to `#/today` | none |

**Old addresses** of 0.4.0 (`screens/practice/redirects.tsx`) go to their new place with `replace`,
so Back does not bounce through them, and keep what still means something:

| Old address | Goes to |
|---|---|
| `#/progress` | `#/today` |
| `#/workspace/<slug>?…` | `#/problems/<slug>?…`, with its set or origin; `#/workspace` alone to `#/problems` |
| `#/roadmap`, `#/roadmap/<id>?…` | `#/learn`; with `topic=<name>`, that topic's lesson |
| `#/wiki` | `#/learn` |

An unknown address shows "No such screen" in the shell. `App.test.tsx` holds each row. The nightlies'
`#/home` and `#/practice`, never in a release, are no longer redirected (B11): they are unknown too.

### The shell

`shell/Shell.tsx` draws the [sidebar](#the-sidebar) beside the screen on every address but a problem,
and on a problem the **workspace bar** (`shell/WorkspaceBar.tsx`) above it: the mark alone (`<Brand markAlone />`, C10: its
accessible name is "MoreCode", which only the sidebar writes), the problem's
**one back** (the workspace says what it is, with `useBarBack`: "‹ Problems", "‹ Review" or "‹ Fixed
window · lesson", after where the [problem was opened from](#a-problem); until it has read that the
place is empty, and with no workspace it is the list as it was left), then the problem's own part (`/`, its name, the difficulty and the topics, the star)
and its actions (the timer, Reset, Run, Submit), and at the right end Settings (`SettingsButton`, an icon
with its name as its tooltip and its `aria-label`, `.mc-app-bar-settings`) and the [update
button](#the-update-button). The problem's two parts are not drawn by the shell: `WorkspaceBar` has
a slot for each, and the workspace fills them with `BarPortal` (`createPortal`, through a
`BarSlotsProvider` that wraps the app in `Shell.tsx`), so `Workspace.tsx` and `CodePane.tsx` keep
the state they draw from. The bar wraps rather than clipping (as it does while Reset asks, in a window too
narrow for the question), and is one row at 1280 px, with the name whole and the timer running, and at
800 px, where the name is what is cut (`desktop/e2e/resize.mjs`). A problem has the design's 14 px text like every other
screen. Settings is a screen, [a page](#settings): the sidebar's Settings is a link to it, and the
bar's button opens the [quick panel](#the-quick-panel) first, whose **All settings** goes to the page.

A **card session and a quiz** have this bar too (`isSessionPath`, S10): the same mark, Settings icon and one back, then
"/" and the screen's name (**Flashcards**, **Quiz: Choosing a cache**), with no pills (C7), and where the
timer, Run and Submit are, the score ("1 right so far", `.mc-bar-count`), from the first answer, right or
wrong. How far along it is, only the progress line under the bar says ("4 of 14").
`screens/session/SessionBar.tsx` fills the two slots as the workspace does, and
the back is the screen's `useBarBack` too. What the back says and where it goes is **where the
screen was opened from**. A link can say so in the address, as a plain query string, as a problem's
origin does (`screens/session/opened.ts`, `readOpened`): `?from=cards` (Cards & quizzes), `?from=review`
(Review) and `?from=wiki&page=<part slug>` (a lesson's part), after `?all=1` when that is there too.
Without one, the shell knows the place that came before the screen: `shell/referrer.tsx`
(`ReferrerProvider` in `Shell`, a `Referrer` that sees each location once, in its own render), named
by `screens/session/back.ts`. Either way the back says "‹ Cards & quizzes", "‹ Review", "‹ Today",
"‹ Learn", or for a lesson "‹ Caching · lesson" (the topic's name, read from the path, and the lesson
that shows it is where the back goes). With neither (the first screen of the window, a reload, a place
with no name, an origin it does not know) the back is **Cards & quizzes** at `#/cards`. A quiz's link
to a lesson part and Back from it are a trip, not a new way in: the screen keeps its origin when it
comes back from where it went (`Referrer.test`).

A screen is a component in `src/screens/` with an entry in `src/routes.tsx`. It renders inside the
shell, under an error boundary that clears on navigation and a `Suspense` boundary for lazy screens.
`useLoad(load)` runs a request with `load` wrapped in `useCallback`, and `shell/states.tsx` shows
what it returns (`Loading`, `ErrorState`, `EmptyState`). Its `refresh` asks again behind what is shown,
and keeps that if the request fails; `reload` shows the loading state.

### What may scroll

**The document never scrolls.** The app is as high as the window, the sidebar (or a problem's bar)
stays in view, and what does not fit scrolls in a box beside it:

| Screen | What scrolls |
|---|---|
| An empty or error state | `.mc-main`, the box around every screen |
| Settings | the page (`.mc-page`) |
| The jump box | its results (`.mc-jump-list`) |
| The sidebar | nothing: it names places only, so it fits a window 460 px high with six subjects (B12, C9); its foot sticks, so Settings is in view whatever happens; `.mc-sidebar` keeps `overflow: auto` only as a guard |
| Today | the page (`.mc-page`) |
| Review | the page (`.mc-page`) |
| Problems | the table (`.mc-table-view`) |
| Learn, Cards & quizzes, a lesson, a page in no lesson | the page (`.mc-page`) |
| A problem | its tab (`.mc-ws-panel`), the wiki's page (`.mc-ws-wiki-body`), the editor, the console (`.mc-console-body`) |
| A problem in one column (760 px) | `.mc-main`; the wiki beside a problem still by itself |
| A card session, a quiz | its box (`.mc-session`), which only a short window scrolls |

Small parts scroll in place too: a wide block of code, a picture, a visual's code, a case's value and the completion list.

**A box that scrolls and holds more than plain text is `position: relative`.** Text for screen readers
only (`.mc-sr-only`) is `position: absolute`, and a box that is not positioned neither clips nor
scrolls it: it is placed against the document, as deep as it is in the box, and the document grows past
the window to hold it. The window then has a scroll of its own, which takes the sidebar's top out of view,
leaves the space under the app empty, and stays when the window is enlarged
([#306](https://github.com/timscave/morecode/issues/306)). Do not hide that with `overflow: hidden` on
the document: `scrollIntoView` scrolls such a box all the same.

`desktop/e2e/layout.mjs` holds this in Chrome and in the desktop app
([desktop.md](desktop.md#the-end-to-end-test)). A new screen, or a new box that scrolls, goes in its
list.

### Back and Forward

The desktop app has no menu bar and no browser chrome, so `shell/historyNavigation.ts` (called once
in `Shell`) moves through the history itself:

| Input | What it does |
|---|---|
| Alt+Left, Alt+Right | Back, Forward, anywhere but in the editor |
| The mouse's back and forward buttons (buttons 3 and 4) | Back, Forward, on release |

Both work **only with the [desktop bridge](desktop.md#the-bridge)** (`useDesktop()`).

- **The editor keeps its keys.** With the focus in CodeMirror (`.cm-editor`), Alt+Left and Alt+Right
  are its own and move the cursor; Back from the editor is the mouse button, or Escape out of the
  editor and then the key.
- **One step each.** A browser already goes back and forward by these keys and buttons itself, so
  there they are left alone: handling them as well could go back twice. In the desktop app the keys
  go through `listenKeys`, so they are quiet while a modal dialog is open. Shift, Ctrl or Cmd with
  them, and a key held down, do nothing.
- It adds nothing to the screen: there is no Back button. What the sidebar remembers is [the
  list's place](#problems).

## The sidebar

`shell/Sidebar.tsx` (M2, B12 and C9 of [the plan](../plan.md); the design is in `docs/design/mvp.md`), a
`<nav>` named "Main", 240 px wide on the chrome's fill (`--mc-color-paper100`) with the chrome's line
(`--mc-color-mutedBorder`) at its right. From the top:

- **The brand**, the mark alone (`Mark`, 20 px, `.mc-mark`: the frame in the ink of its surroundings,
  the dot in `--mc-color-accent`, no tile, B10) and "MoreCode", a link to Today (`Brand`; the
  workspace bar has it without the word, `markAlone`). The mark is the app icon's drawing (`desktop/build/icon.svg`) without
  the icon's tile; no theme has a `brandTile` key any more.
- **Search**, a button with `Ctrl K` in mono at its right (`aria-keyshortcuts="Control+K"`);
  it opens the [jump box](#the-jump-box), and no longer navigates to the list. In the rail it is the
  search icon alone, its shortcut hidden and its name kept as its tooltip.
- **Today** (`#/today`) and **Review** (`#/review`), each with its Lucide icon, Review with a **due
  badge**: `due` of `GET /api/reviews`, the rows of today's queue, a deck with cards due counted once
  (S12; `useDueCount` in `shell/useDueCount.ts`). It has " due today" for a screen reader, and is not
  drawn at 0.
- **A row per subject**, under a 1 px line: [below](#a-row-per-subject).
- **At the foot**, the [update button](#the-update-button), then **Settings**, a link to the
  [page](#settings), lit (`aria-current="page"`) on `#/settings`. It opens no panel: the
  [quick panel](#the-quick-panel) is the problem bar's.

### A row per subject

C9 of [the plan](../plan.md), which replaced the sections of S1. Below Review the sidebar has one row
for each subject the installed packs teach, in the order of `GET /api/subjects`
(`shell/subjects.tsx`: `SubjectsProvider` reads it when the shell opens and again on each change of
the whole data; `useSubjects`, `useSubjectRows`). Until the server has said, or when it could not,
there is Algorithms' row alone, so there is always a way to the problems.

- **The row** is the subject's icon and its name, the server's. The icon is the one thing the UI knows
  by the subject's id (`LOOKS` in `shell/subjects.tsx`): Lucide `code` for Algorithms, `network` for
  System design, `database` for `data-engineering`, `chart-line` for `machine-learning`, and
  `book-open` for any other. It says no count: what is due is on Review's badge and on the tab.
- **It is lit** (`aria-current="page"`) on the subject's page and on every lesson of it (`subjectAt` in
  `shell/places.ts`, by the address), so one item at most is lit.
- **It opens** the tab last open in the subject (`useSubjectAddress`), Learn the first time, and
  Problems as it was left (B1). `SubjectPage` tells which tab is open (`rememberTab`); it is in memory
  for as long as the page lives and [kept after a restart](#where-you-left-off). On the page itself the
  row does nothing, not even a move to the same address; on a lesson it goes to the page.
- **A new subject** needs no change here: a pack that teaches it gives it a row and a page. The id is
  a variant of `Subject` in `morecode-judge` (`pack/manifest.rs`) and of the API's, and an entry in
  `LOOKS` gives it an icon of its own.
- **A short window.** Up to 640 px high everything is a little tighter (`@media (max-height: 640px)`
  in `Sidebar.css`: items of 25 px, 30 px in the rail, less space around), so that six subjects fit a
  window 460 px high at every text size, and beside the update card at its highest at up to 100%. At
  150% with that card they do not: the foot is `position: sticky`, so Settings is still in view and
  the rows scroll under it.

`shell/Subjects.test.tsx` holds the rows and their order, the lit one, the tab a row opens, also after
a restart, and that a third subject, known to the UI or not, adds one row and one page;
`sidebarItems.test.tsx` that every item leads to its own screen after any mix of moves.
`desktop/e2e/layout.mjs` walks both subjects' screens in Chrome and the app, on the repository's
`packs/` given by `MORECODE_PACKS` (`withSystemDesign` in `support.mjs`), and the sidebar with six
subjects at 1280 × 460 and 800 × 460.

**No learning path** (B12, which replaces M3). The sidebar names places only: it has no "Learning path"
label, no topic and no "See all" link, and it reads nothing of `GET /api/path`. Two faults came of
the eight topics around "the current one": on a lesson, Learn and the topic's row were both lit, and
in a window under about 540 px high the sidebar scrolled, with Settings out of view. Topics are
picked in any order now (B13), so a window of eight around one meant nothing. The topics are on
[Learn](#learn) and in [the jump box](#the-jump-box), and the lit item is always one place: on a
lesson, on each of its parts and on a wiki page in no lesson, its subject alone has `aria-current="page"`.
The sidebar's only read is the due badge's, asked again on each change of address, as no event
announces a solve or a review. A lesson's **Read** tells the sidebar nothing; the lesson reads its
own state again.

Every item is a link or a button, so Tab reaches each in this order. Items are 30 px high with a
6 px radius, on `--mc-color-paper200` when pointed at and `--mc-color-mutedBorder` when lit.

**Under 900 px** (which covers the app's smallest window, 800 px) it is a **rail** 56 px wide: the
icons alone, each name kept for a screen reader (`.mc-side-text`) and in its tooltip (`title`), the
badge over its icon (B12 leaves it as it was). `shell/Sidebar.test.tsx` holds the badge, the
tooltips, Settings, that the sidebar lists no topic and that one item at most is lit;
`desktop/e2e/layout.mjs` holds the rail's width, that the window never scrolls at 800 px, and that
the sidebar does not scroll and has Settings in view at 1280 × 460.

## A subject's page

`screens/SubjectPage.tsx` (C9 of [the plan](../plan.md); `docs/design/mvp.md`, "A subject's page"): the
subject's name as the page's one `h1`, its places as tabs, and the screen of the one that is open.

- **The places** are in `shell/places.ts`: `placesOf(subject)` is Learn, then Problems for Algorithms
  and Cards & quizzes for every other subject. Each keeps the address it had: `#/learn`,
  `#/problems`, `#/sd/learn`, `#/cards`; `placeAt` says which one an address is.
- **It is a layout route** (`routes.tsx`): the places are its children, drawn in its `<Outlet />`, so
  from one tab to the other the title, the tabs and the focus stay, and only the screen changes. The
  page then starts at its top. The place's own screen (`Learn`, `Problems`, `Cards`) has no title, and
  its loading, empty and error states are under the tabs; an empty state's title is there an `h2`
  (`heading` of `EmptyState` and `ErrorState`).
- **The tabs** have [Review's](#reviews) look (`.mc-rv-tabs`) and its keyboard: one tab stop, and the
  arrows, Home and End open another. Each is a link (`<Link role="tab">`), so a click is a move that
  Back undoes. The one that is open does nothing when pressed. Problems goes to the list as it was
  left.
- **The counts** (`subject/useTabCount.ts`): the subject's `problems` of `GET /api/subjects` ("152"),
  and the cards due over `GET /api/decks?subject=…` ("15 due"), read again on each change of tab; none
  at 0.
- **Any other subject** has its page at `#/subjects/<id>/learn` and `#/subjects/<id>/cards`
  (`NamedSubject` reads the id). One that no pack teaches is "No such screen".
- **What scrolls** is the page (`.mc-page`), but on Problems, where the page is as high as the pane
  and only the table scrolls (`subject/subject.css`).

## The jump box

`shell/JumpBox.tsx`, with its matching and the lists it keeps in `shell/jump.ts` (M11, B9; the
design is in `docs/design/mvp.md`, "The jump box"). Ctrl K (or Cmd K) anywhere, the editor included,
or Search in the sidebar and its rail, opens a modal `<dialog>` named "Search" over
the screen you are on: one combobox, then a listbox of lessons and problem names. The key is caught on the window
before anything else sees it, so CodeMirror does not take it, and `listenKeys` makes it quiet while
another modal dialog is open. Escape, the dialog's cancel and a press that began and ended outside
close it and give the focus back to what had it (the sidebar button, or the editor); Tab stays in the
field, a press that began inside does not close it, and Ctrl K again keeps it open with what was typed
selected.

- **Every subject (S15).** With more than one [subject](#a-row-per-subject) the dialog also reads
  each other subject's path (`GET /api/path?subject=…`), `GET /api/decks` and `GET /api/quizzes`, behind
  the rest and kept for the `Api` client (`cachedSections`, `rememberSections`); one that cannot be
  read leaves its rows out. The lessons of every path are ranked as one (`jumpSectionLessons`) and
  each says its subject ("System design · lesson · 12 min", "Caching · System design · part");
  a **Cards & quizzes** group between Lessons and Problems lists the decks, by their topic, and the
  quizzes, by their title (`jumpPractice`, at most `MAX_PRACTICE`, nothing with nothing typed): "System
  design · flashcards · 3 due" opens `studyAddress` (the due cards, or `?all=1` when none is due),
  "System design · quiz · best 7 of 10" opens `quizAddress`. The placeholder names decks and quizzes
  too. With one subject none of this is read and every row is as before.
- **The names** come from `GET /api/problems` and `GET /api/path` (no new route, command or tool:
  `docs/parity.json`'s `problems` and `path` entries name the jump box). The problems are in the
  server's own order (easiest first while topics are
  hidden). What the dialog read last is kept for the `Api` client (`cachedProblems`,
  `rememberProblems`), and the next time it opens it shows that at once while it reads the problems
  again behind it. Problems does not leave its list there: it reads them in path order, which
  groups them by topic. The server's `topics_hidden` is honoured: no Topic pill when a problem's
  topics are hidden. Switching the hidden topics drops the kept list (`onBlindChange`), and the
  dialog's read waits for a switch still being saved (`blindSettled`), so a topic never shows from
  a list read before it. The path's topics are read behind them and kept the same way
  (`cachedTopics`, `rememberTopics`); a path that cannot be read leaves the lessons out and nothing
  else, and the "Could not load problems." note is for the problems alone.
- **Lessons** (`jumpLessons`) are the topics of the path that have a page to read, and each one's
  parts, but not the overview (it is the topic's own row): in the path's order, a topic then its
  parts. A part is a row of its own so that a name found inside a lesson, "Window with a deque",
  opens there. They are ranked as the problems are (below), at most five (`MAX_LESSONS`), and only
  once something is typed: with nothing typed the box shows the first eight problems alone, so the
  first row, Enter's, is still the problem to go on with. A lesson opens `/learn/<topic>`; a part
  opens `partPath` (`/learn/<topic>/<page>`).
- **One list.** The rows are the lessons, then the problems: one `Row` list for the keys, so Up
  and Down move through both and wrap from the last problem to the first lesson, Enter opens the
  active row, and the active row is kept by a key of its own (`lesson:<topic>`,
  `part:<topic>/<page>`, `problem:<slug>`) and not by its place. In the listbox the rows are in two
  `role="group"`s, named by their headings, **Lessons** and **Problems** (`.mc-jump-heading`); a
  group with no row has no heading. The first row scrolls to the top of `.mc-jump-list`, so its
  heading is in view with it. The problems' order is made in `jumpResults` and nowhere else.
- **Matching** (`jumpResults`, `jumpLessons`; both use `ranked`) folds case and accents as the list's search does (`nameOf`). With
  nothing typed it shows the first eight problems in the server's order. Otherwise a title matches
  when it is the name typed exactly, when every word typed starts a word of it, or when the title
  holds the text as typed; an exact name comes first, then word starts, then the titles that only
  hold the text, each group in the server's order (the path's, for lessons), at most eight
  problems. The problem [left half done](#problems) comes before all of them when it matches (with
  nothing typed, it always does), also when it would have been past the eighth; the others keep their
  order. Names only: Problems keeps its own search, and no screen or setting is found here.
- **A lesson's row** is an `option`: the [status dot](#shared-parts) of the topic's state (a part's
  is done once it is read, else not started), the title (cut as below), and in Muted text
  (`.mc-jump-aside`), not in pills, "Lesson · 9 min" for a topic (just "Lesson" with no read time)
  or "<topic> · part" for a part.
- **A problem's row** is an `option`: a 16 px [status dot](#shared-parts) (`StatusDot`, done for
  solved), the name (cut with the whole of it in its tooltip), its Difficulty pill in that difficulty's
  colours and its main topic's pill in the accent's soft colours. The active row is marked
  `aria-selected` and the combobox names it with `aria-activedescendant`; Up and Down move and wrap,
  and keep it in view in `.mc-jump-list`, which scrolls by itself and is positioned for it. The
  active row is kept by its key, so the fresh list coming in does not move it. Enter or a click
  opens `/problems/<slug>`. With nothing matching, the combobox is collapsed (`aria-expanded`), the
  listbox hidden, and the status says why ("Nothing matches."); otherwise the status, for a screen
  reader alone, says how many results there are.
- **The dialog** is on `--mc-color-card` over `--mc-color-scrim` with the modal elevation and the
  outline's hairline, so Paper dark, where the card is darker than the chrome, still separates from
  the screen behind. Its pills use the success, warning, danger and accent colours of [the
  themes](#themes); no colour is written outside them.

`shell/JumpBox.test.tsx` covers the keyboard, the pointer, the lessons and their parts, the editor
(Ctrl K there leaves the code as it was) and the hidden topics; `shell/jump.test.ts` holds the
matching of problems and of lessons, with property tests. `desktop/e2e/layout.mjs` walks the dialog
open, with lessons and problems in it, at every size and text size, and checks Ctrl K in the
editor and the sidebar button, the rail at 800 px included.

## Shared parts

What #391 to #402 build on, with its rules in one place. Each has a test beside it
(`components/indicators.test.tsx`, with property tests).

- **The status dot** (`components/StatusDot.tsx`): `done`, `progress` or `todo`, a 16 px circle (done
  filled with the action colour and a tick, in progress a ring of the action colour, not started a thin ring of
  `--mc-color-externalBorder`). Topics have no number (B13), so it is the same dot on every screen,
  [Learn](#learn) included: it had a 22 px form with the topic's number in it
  ([#399](https://github.com/timscave/morecode/issues/399)), which is gone. It is a `role="img"`
  named by its state ("Done", "In progress", "Not started", in `STATUS_NAMES`), so it never relies
  on colour.
- **The review step** (`components/ReviewStep.tsx`): a review's place in the four days of
  [M4](../plan.md), 1, 3, 7 and 30 (`REVIEW_DAYS`). `step` is the API's `Review.step` as it is,
  counted from 0 (0 is Day 1, 3 is Day 30), so a screen passes it straight through;
  `reviewStepOf(review.step)` gives `null` for no step (before the first solve, once mastered) and
  for a number out of range, and a screen then draws none. Four bars, done ones in the action
  colour, the current one on `--mc-color-step-current`, later ones on `--mc-color-step-future`, then
  "Day 3"; its accessible name counts from 1, as people do: step 1 is "Day 3 review, step 2 of 4"
  (`stepLabel`). `segments(step)` is the rule. `components/StepTip.tsx` is the same step with a
  [tooltip](#a-row-that-is-a-link).
- **The action pill** (`components/ActionPill.tsx`, `.mc-action-pill`): a word in the action's
  colours (`--mc-color-action-fill`, `--mc-color-action-text`), 12.5 px, 600, radius 4, padding
  1 px 7 px, 10 px after the name it follows. The half-done problem's **Open** on
  [Problems](#problems) and the current topic's **Continue** on [Learn](#learn) are this one part,
  so they look the same in every theme.
- **The look** (M1). Paper takes the design's colours and Paper dark matching ones. Three keys are new in
  [the themes](#themes): `color.action` (`fill`, `hover`, `text`), the green of the one main action on
  a screen and of a done mark, `color.callout` (`fill`, `border`), the quiet box of a note, and
  `color.step` (`current`, `future`), the review step's bars. Inter
  stays for the text and Fira Code for code; controls have a 6 px radius.
- **Page classes** (`styles/shell.css`): `.mc-page` and `.mc-page-inner` (a screen that scrolls as one
  page, 880 px of text at most, starting 28 px from the top on every page of the sidebar),
  `.mc-page-title` (a screen's 30 px heading), `.mc-button-primary`
  (the action colours, on a `.mc-button` only; `a.mc-button` makes a link look like a button) and `.mc-sr-only`.

### Lists

Review's three tabs, Problems, Cards & quizzes and Today's due list are one kind of table, with
one stylesheet, `components/list.css` (C1, [#495](https://github.com/timscave/morecode/issues/495)).
**The name is the last thing to shrink**: it is never cut, other columns leave before it is narrow,
and it wraps. A list is a `<div class="mc-list">`, a size container named `mc-list`, around a
`<table class="mc-list-table">`; so the form follows the list's own width, whatever the sidebar or
the window does. The cells say what they are, and a screen writes no rule for either form:

| Class | The cell |
|---|---|
| `mc-list-state` | the [status dot](#shared-parts), before the name |
| `mc-list-name` | the name, a [`RowLink`](#a-row-that-is-a-link) when the row opens something; `--list-indent` on the row moves it in, with what is under it |
| `mc-list-fact` | a fact: a column when wide, on the second line when narrow |
| `mc-list-leaves-1` … `-4` | a column that leaves, 1 first. One that is not also a `mc-list-fact` is in no two-line row |
| `mc-list-due` | the due pill: before the end, at the right in both forms |
| `mc-list-word` | in a fact, a word its header says ("15 cards **due**"): written in two lines only |
| `mc-list-end` | the chevron or the star, at the right; `--list-end-width` is its width in two lines (16 px, the chevron's, unless said) |

- **Columns** from 760 px of list. The four widths are 74em, 62em, 56em and 50em of the list's text
  (1036, 868, 784 and 700 px at 100%), each about where the name would have less than 23em (320 px),
  so a larger text, whose columns are wider, reaches them sooner. With a list of at most 880 px, what
  leaves first is not seen at 100%. A screen gives each column the number that fits what is beside it.

  | List | Leaves, in order |
  |---|---|
  | Review, the problems due | Last solved (2), Difficulty (3) |
  | Review, the decks due | Last studied (4) |
  | Review, Upcoming and Mastered | Difficulty (3) |
  | Problems | Topic (4) |
  | Cards & quizzes | none |
  | Today | none |

- **Two lines** under `max(760px, 44em)`, which is 760 px up to 125% text and more above it: the row
  is a flex box, the name takes its first line, the facts wrap on the second, and the dot, the due pill
  and the end are placed at the sides, with room kept for them. Under 32em (a browser's narrow window)
  a list with due pills puts them and the chevron on the facts' line.
- **For a screen reader** a row is the same in both forms. Chromium keeps the roles of a table
  whose parts are laid out otherwise, and the header is hidden from sight only, so each fact still has
  its column's name. Two rules follow: a **header has the same classes as its cells**, or it would
  name the column beside it, and an **empty cell is not hidden**, for the same reason.
- **A row has no button** for what it opens: it is [its own link](#a-row-that-is-a-link).
- A pill or a word in a fact that may be long takes `max-width: var(--list-fact-max, 150px)`, or the
  class `mc-list-cut`: cut at that width in a column, at the list's in two lines.

`components/list.test.tsx` holds the classes in every list, with names of 70 characters, and
`desktop/e2e/layout.mjs` what needs a layout: at every size, no name cut, no action out of its list
and no list that scrolls sideways, and in Chrome the same with long names and the rows a screen
reader has in two lines.

### A row that is a link

A row that opens something is its own link, with a chevron and no button (C3,
[#497](https://github.com/timscave/morecode/issues/497)): every row of Cards & quizzes, of Today's
due list, of Review's three tabs and of a lesson's practice. `components/RowLink.tsx` has the two
parts, and `components/rowLink.css` their one style, for a `<tr>` of a [list](#lists) and for an
`<li>` alike:

```tsx
<tr className="mc-link-row">
  <td className="mc-list-name">
    <RowLink to={address} does="quiz, best 5 of 5, take again">
      Caching
    </RowLink>
  </td>
  <td className="mc-list-end">
    <RowChevron />
  </td>
</tr>
```

- **One link per row.** The name is the real `<a>`, and its `::after` covers the row, so a click
  anywhere opens it, a middle click opens it as any link, and it is one tab stop. The row needs the
  class `mc-link-row`: it is what the cover is placed in. A `<button>` in the row (a deck's fold)
  is beside the link, never in it, and lies over the cover.
- **A second link** (C4), to something else than what the row opens, is alone in a cell with the class
  `mc-row-second`: `<td className="mc-list-fact mc-row-second"><Link …/></td>`. The cell lies over the
  cover and the link fills it, so it is one more tab stop, and its tooltip shows. Its accessible name
  tells it apart from the row's: "Quiz: Caching, best 5 of 5". Only a part's quiz on Cards &
  quizzes is one.
- **`does`** is what the row says and what opening it does. The link's accessible name is the name,
  then that: "Caching, quiz, best 5 of 5, take again", "Eviction, part of Caching, new, start",
  "Two Sum, review". `studyDoes` and `quizDoes` (`cards/cards.ts`) and `rowDoes`
  (`review/queue.ts`) have the words.
- **Under the pointer**, or with the focus on its link, the row fills with Paper and the 16 px
  chevron goes from the external-border colour to ink.
- The cover is over the cells, so a tooltip (`title`) on something in the row does not show. The
  review step's does (C2): `StepTip` (`components/StepTip.tsx`) listens to its `mc-link-row`, and shows
  while the pointer is over the step's box and while the row's link has the keyboard's focus, until
  Escape. So the step is no dead spot and no second tab stop. Give it an `id`, and the row's `RowLink`
  the same one as `describedBy`: a screen reader then reads it after the link's name.
- Problems is not one of these: its row ends with the star and has no chevron, and a click on it is
  handled by the row (`ProblemTable.tsx`). Nor is Learn, whose rows have no chevron at the right.

`components/list.test.tsx` holds that each row has one link, a second only in its own cell, and no
button, and `desktop/e2e/layout.mjs`, at 1280 and 720 px, that no point of a row is dead, that a click
on the chevron and Enter on the name open the link's address, that a fold is not under the cover,
and that every point of a second link's cell is that link's, which Tab reaches after the row's; and,
at 480 px too, that the step's tooltip shows by the pointer and by the keyboard, whole and over all else.

## The update card

`shell/UpdateCard.tsx`, at the foot of the [sidebar](#the-sidebar) above Settings, and
`shell/UpdateButton.tsx`, on a problem the last item of its bar, after Settings. They show what the
[bridge](desktop.md#the-bridge) says: `state()` once, then each `onState`; `shell/updates.ts` holds
what they share. What each state looks like is in [updates.md](updates.md#the-ui). Without a bridge
they render nothing, and so do `unsupported` and `disabled`.

- **The idle line** in the sidebar: `Up to date · Check`, a link-style button that checks at once.
  A check from it that found nothing says the version is the latest for 3 s; one that failed says
  why for 5 s, then the line returns. A check the timer started says nothing. The rail shows no
  line: it has no room.
- **The card** takes over from `available`: the version, **Download** (a primary button), and, while
  it downloads, a bar filling to `percent` with `N of M MB` from `transferred` and `total`. Nothing
  downloads until the click. In `ready` it is **Restart to update**; in `installing`, disabled; in
  `error`, the short message in the danger colour and **Retry**, with a **Release page** link when
  the shell gives one, which opens outside the app.
- **The notes** (`shell/UpdateNotes.tsx`): hovering or focusing the card, or a click on **What's
  new**, shows a popover beside it — **What's new in X**, `Released <day> · <size>`, the release's
  notes as Markdown (the same component the lessons use; no raw HTML), and a link to the release
  page. Escape, or leaving the card and the popover, closes it. It sits after the card's own
  elements, so it is in the tab order after them, and the focus can cross to it.
- **The rail** (under 900 px of window, the sidebar's own breakpoint): one icon button in the foot
  over Settings, with a dot for `available`, the filling ring for `downloading`, the restart icon
  for `ready`. Its title and accessible name say the state; its popover is the same as the card's.
  A refused restart (`busy`, `cancelled`, `failed`) is said beside the rail's foot, over the screen
  (`position: fixed`), as the rail clips what overflows it. The text is kept apart from the state,
  so it survives `ready` → `installing` → `ready`, whichever of the answer and the change arrives
  first.
- **The bar's button**: `Update X` for `available`, the percentage over a filling background while
  it downloads, `Restart` for `ready`, `Installing…` disabled, `Retry` for `error`, with the error's
  message beside it and the same popover below it. It takes only the width it is given: a long
  error is cut, with the whole of it in the tooltip.
- Wherever the popover is, its spinner and ring stand still under `prefers-reduced-motion`
  (`.mc-spin` in `shell.css`).

## The sandbox notice

`shell/SandboxNotice.tsx`. When the sandbox is `degraded` ([D6](../plan.md): only the
resource limits hold), a warning says what a run can reach (the files this user can read, other
programs' environments, local sockets) and links to Settings, whose "Full report" is the report. It
appears in two places:

- on the [Problems](#problems) screen, above the filters;
- on [a problem](#a-problem), under the workspace bar with Run and Submit, above the editor.

`Shell` wraps the screens in `SandboxNoticeProvider`, which asks `GET /api/machine` once and keeps
the level, so a screen does not ask again. The notice is a named region (`Sandbox warning`) with its
words and an icon, so it does not rely on colour, and its colours are the theme's `warning*`
variables.

- **Once per session.** The close button dismisses it everywhere: the provider remembers it for as
  long as the page lives, so it stays away on the other screen too, and a reload shows it again.
- **Only when degraded.** `full` and `container` show nothing, and so does a failed or missing
  answer: the level is then not known, and a notice that may be false is worse than none.
- `npm run dev:mock` shows it with `?sandbox=degraded` before the `#`
  (`http://localhost:5173/?sandbox=degraded#/problems`); `?sandbox=container` shows the other level.

## Today

`#/today`, the sidebar's **Today**, where the app opens (M6 and M7 of [the plan](../plan.md); the design is
in `docs/design/mvp.md`): `screens/Today.tsx` with its parts in `screens/today/`. `#/` is
[`StartPlace`](#where-you-left-off), which goes there. It is a [page](#what-may-scroll) (`.mc-page`) on
the shell's main column, so its surface is the theme's page colour (`--mc-color-card`, white in Paper),
not the chrome's beige; the page scrolls by itself. The server sends every number and every order; the
screen only picks and lays them out (`today/model.ts`, with property tests).

It reads four routes, each on its own, so one failing leaves the rest: a part that fails says "Could
not load …" with **Try again** in its place. All are read each time the screen opens, as no event
announces a change.

| Route | For |
|---|---|
| `GET /api/reviews` | today's queue (`queue`: the problems due and the decks with cards due, S11) |
| `GET /api/path` | Pick up and Start here (the `current` topic, its group and read time) |
| `GET /api/path?subject=system-design` | with a System design pack installed, its Pick up card (S13) |
| `GET /api/problems/<slug>`, `GET /api/drafts/<slug>` | Pick up's problem [left half done](#problems), when there is one |
| `GET /api/activity?weeks=53` | the year of the activity map, and the streak (`current`, `longest`, `today_done`) |
| `GET /api/today` | the solved and total counts and the cards known (summed over its areas, one per subject) and the time estimate of the review step |

From the top:

- **The date** ("Thursday 17 December", Muted), the title **Today** and **Start review · 6** (primary, a
  play icon) at the right, which is Review's own button (`StartReview` in `screens/review/`, so the
  two cannot differ; C12). It opens the first row of the queue: a problem as a review, `#/problems/<slug>?from=review`,
  as the [Review screen](#reviews) does (the bar says "‹ Review", and the arrows go along the due
  problems), or a deck's session of its due cards, `studyAddress` (`#/study/<subject>/<topic>?from=review`). No
  button when nothing is due.
- **One line of numbers**, a list named "Your numbers", with a rule under it: the flame and "**6-day
  streak**. One review today keeps it." ("Solve a problem today to keep it." with nothing due,
  "Done for today." once something is done, "Start a streak today." at 0), "**6** due · about
  116 min" (the rows of `queue`, as the badge counts them, and the server's estimate, left out without
  one or with nothing due), "**23** of 150 solved" in the Easy text colour, and with a pack that has
  flashcards "**32** of 160 cards known" (`cards_known` and `cards` of `GET /api/today`'s areas; S13).
  What is in review and what is mastered are not here: they are the counts on Review's tabs (C12). While
  any of the three routes loads, or after one fails, the line says so in its place.
- **Activity** (`today/ActivityMap.tsx`; M7), the last year as a map, and "Best streak: 11 days" at the
  right of its heading (the streak's `longest`, which the server counts over every day, and left out
  at 0). A column is a week with Monday at the top, the newest at the right, with the month's name over
  the first week that begins in it and Mon, Wed and Fri beside their rows. A day is as strong as what was
  done in it, in five steps of `--mc-color-action-fill` over the quiet square, the steps of
  `morecode activity` (`levelOf`: nothing, 1, 2, 3 or 4, 5 or more), with a key under the map. Today
  has a frame, and is white until something is done. A day's tooltip is its sums ("Monday 21
  December: 2 solved, 1 reviewed"), and the map is one picture to a screen reader, with the year's sums.
  Days before the first and after today are blank places. `weeksOf` makes the columns.
  - **It never scrolls.** A day is sized so that the year fills the line, between 11 and 16 px (times the
    text scale). Where 11 px do not fit, the oldest weeks drop, whole: the weeks are in the page newest
    first, in a `row-reverse` that wraps, as high as one row.
- **Due for review** (`today/DueTable.tsx`), a heading with no count and no link beside it (C12), over
  one row for each row of `queue` (S11). The rows are in Review's groups, `DueGroups` with
  `heading="h3"` and `labels="several-due"`: a label per subject when two have something due, and none
  when one has, even with two installed, as its count would be the line's again. A group is a list
  of its own. A deck with cards due is its topic's name and "3 cards due" in the muted 13 px
  (`.mc-today-cards`, in the name's cell; under the name in two lines), with no pill and, in a group
  of decks alone, no Topic column; it opens its session (`rowAddress` in `screens/review/queue.ts`). A
  problem is the title and its Topic pill (`.mc-today-topic`; the main topic, left out while topics are [hidden](#hidden-topics);
  a switch in the quick settings over Today reads the reviews again, as `onBlindChange` asks).
  A row is [its own link](#a-row-that-is-a-link). The step, the difficulty and when it was last
  solved are the Review screen's, not repeated here (B6). It is a [list](#lists), with its header for
  a screen reader only. The row opens the problem as a review, as Start review does. With nothing due: "Nothing to
  review today. Solve a new problem and it comes back tomorrow." and **Find a problem**, an ordinary
  button, as Pick up has the action. The table is `queue`: at most five problems as the server says,
  and every deck with cards due, as the sidebar's badge counts.
- **Pick up where you left off**, a callout (`today/PickUp.tsx`). With a problem [left half done](#problems)
  (B2; `today/halfDone.ts` reads it, `GET /api/problems/<slug>` and `GET /api/drafts/<slug>`, each
  time Today opens): "Continue <title>", then its difficulty, its main topic (left out while its
  topics are [hidden](#hidden-topics)), "your draft from Tuesday is kept" when it has a saved draft
  (the day is `savedDay` in `today/words.ts`: today, yesterday, the weekday within a week, then the
  date) and "12:31 on its clock" while the [timer](#the-timer) holds it, no bar, and **Open lesson**
  (its topic's lesson; the path's current one while its topics are hidden; none for a topic with no
  lesson) beside **Continue** (named "Continue <title>"), which opens it at the address it was left
  at. While that is read the section says so. Otherwise the path's current topic (the one in progress
  worked on last; B14), "lesson read · 2 of 5 problems solved" (no place number: topics have no
  number, B13) (the lesson part says "lesson not read" or "1 of 3 lesson
  parts read", and is left out for a topic with no lesson; the problems part for a topic with none),
  a 4 px bar of its share solved (not drawn for a topic with no problems), **Open lesson** and
  **Solve <next problem>**, the first problem of the topic in its order that is not solved; with
  every problem solved there is no Solve button. Open lesson is the topic's
  [lesson](#a-lesson), `#/learn/<topic>` (`lessonPath`), and is left out for a topic with no
  lesson. The 36 px tile holds the topic's own drawing, [`TopicIcon`](#topic-icons) at 20 px; a
  topic with no drawing, and a half-done problem whose topic is hidden, has no tile at all
  (`hasTopicIcon`), so the text starts at the card's padding. With every topic done it says so
  and offers **Browse problems**. When no pack has a path the section is left out.
  - **The card's states** are `PickUpState` in `today/model.ts` (`pickUpState`: `start`, `next` and
    `done`, from the path) and Continue (from `useHalfDone`, which comes first). Each makes a `Card`
    of its own heading, tile, words and buttons (`pathCard` and `continueCard` in `PickUp.tsx`),
    which one layout draws; a new state is one more builder.
  - **Start here** is `start`, a first start: every topic of the path is not started
    (`firstStart`), nothing read or solved. The card is headed "Start here", says "Foundations · 2 min read" (the topic's `group` and the lesson's `minutes`, each left out when it
    has none) and has one button, a primary **Read <topic>** to its lesson. A topic with no lesson
    gets **Solve <first problem>** in its place.
  - **System design's card** (S13, `designCard`): with a System design pack installed and its path's
    current topic in progress, a second card under the first, 8 px apart (`.mc-today-pick-list`):
    no tile (System design's topics have no drawing), "Continue Caching", "System design · 1 of 4
    lesson parts read · 6 of 14 cards known", **Open lesson** (`#/sd/learn/<topic>`) and **Study 3
    cards** (`studyAddress`; **Study cards**, every card, when none is due). It is left out when
    nothing there is started, and with one subject it is never read.
  - **One primary button** on the page: Start review while something is due. `Today` passes
    `primary={false}` to the card then, so its Solve or Continue is an ordinary button; with
    nothing due the card's one main button (Read, Solve, Continue, Browse problems) is the primary.
- **Small windows.** The due list has [two lines](#lists) to a row, with the Topic or a deck's cards due
  under the name.
  Under 900 px the sidebar is the rail ([the sidebar](#the-sidebar)).

The area cards and Progress by topic are gone, with their tests: the learning
path is on Learn. `screens/Today.test.tsx` holds the states (reviews due, nothing
due, a first start, Pick up, one primary button in each state, the tile's drawing, the map, a part
failing),
`screens/today/model.test.ts` the rules. `npm run dev:mock` shows it with the mock's routes
(`api/mockHome.ts` serves activity, whose `longest` counts every day, and `GET /api/today`).

## Problems

`#/problems`, the list of problems as the design draws it ([#398](https://github.com/timscave/morecode/issues/398);
`docs/design/mvp.md`, "Problems"): `screens/Problems.tsx`, with its parts in `screens/problems/` and
its addresses, place and way up in `screens/practice/`. It was **Practice** until #390, with a
List | Roadmap switch, and its own-lists menu, set sections, Pick one, "To review" status, Open mark
and runtime column went with #398. It is the second tab of [Algorithms' page](#a-subjects-page), with
no title of its own (C9): its count; **one row of filters** (a search, then **Set**, **Topic**, **Difficulty** and **Status**, selects that name
themselves, and **Starred only**, a star that toggles), a rule under it; and the
table. `GET /api/problems?sort=path` is asked once, with no other filter (and
`GET /api/sets` for the Set select), and the list filters in the page, so a keystroke needs no
request. `problems/filters.ts` repeats the [server's search](catalog.md#search) rules, text
included: change them together.

- **The table** (`problems/ProblemTable.tsx`): a [status dot](#shared-parts) (solved is done,
  attempted is in progress), the name (a link to `#/problems/<slug>`), the topic pills, the
  difficulty pill (Easy, Medium and Hard in the success, warning and danger colours) and a 32 px
  **star** button (`Star <title>`, `aria-pressed`; amber when starred, `--mc-color-externalBorder`
  when not). **One list by topic, easiest topics first, that scrolls inside its pane**, no pages; the
  page itself never scrolls (it is as high as the pane, only `.mc-table-view` scrolls).
  The path's order is the server's (`sort=path`): topic by topic, a topic's problems in pack order.
  A click anywhere else on a row opens the problem. It is a [list](#lists) with columns of fixed
  widths, so that the rows drawn do not change them.
- **The filters.** They fit on one row down to 1000 px of window with the sidebar open; the search
  takes what the others leave, and under 150 px of it the row wraps. A select is a
  `problems/FilterSelect.tsx`: its empty choice (`""`) reads its name, a chosen value takes the
  name's place, and `aria-label` keeps the name for a screen reader. The star is `.mc-starred-only`,
  with `aria-pressed` and its name as `aria-label` and tooltip. **Set** is a pack's set (Blind 75,
  NeetCode 150): it keeps those problems, in the path's order, not the set's own, with no section
  titles. **Topic** finds a problem under any of its topics. **Difficulty** is one; **Status** is
  Solved or **Not solved** (a problem not started and one attempted). A pack with no set has no Set
  select. **Clear filters** clears them all, the set too.
- **Empty.** With Starred only and nothing starred: "No starred problems yet. Star a problem to find
  it here later." Otherwise "No problems match these filters." with **Clear filters**. A set that
  cannot be read shows the reason with **Try again** and **Show all problems**.
- **The count**, said once (B6), over the filters, a `role="status"` (`problems/count.ts`,
  `countLine`): "152 problems · 48 solved", "75 of 152 problems · 30 solved" with a set or another
  filter, "12 starred · 9 solved" with Starred only. "Solved" counts the picked set's problems, or
  all, not what the other filters keep. It says nothing of the order. Nothing counts under the list.
- **Addresses** (`practice/address.ts`, the one place that writes and reads them):
  `problemsParams` writes `#/problems?set=blind-75&text=sum&difficulty=easy&topic=Trees&status=unsolved&starred=true`,
  the set first, then the filters, named like the route's parameters (`difficulty` more than once is
  still read, and the select then names them all until another is chosen). `status` is `solved` or
  `unsolved`; the `todo` and `attempted` earlier versions wrote read as `unsolved`, and `review`,
  which moved to the Review screen, as no status. `topic` is the Topic filter, in a set too. Filters are written with `replace`, so typing adds no history entry
  and Back from a problem restores them. `PROBLEM_PATH` tells a problem's address apart.
- **The address is followed** (`problems/useUrlFilters.ts`, #335). The screen keeps its own copy of
  the filters so that typing never lags behind the router. What it wrote itself (a `REPLACE` that
  carries its mark) is not read back; any other change of the address is, whether it is a link, Back
  or an address typed by hand. A typed address has no key of its own (`default`, as the first entry
  has), so a change is the key and the query together. `Problems.test.tsx` types addresses into a
  hash router, and `desktop/e2e/browser.mjs` does it in Chrome.
- **Problems always opens the list** (B1), from its tab and, when that was the tab last open, from
  Algorithms in the sidebar, as it was left: the set, the filters, the
  topic and the scroll of [the place](#problems). From Today, Review, Learn, a lesson or Settings it
  goes there. A problem has no sidebar: its workspace bar has its own [one back](#a-problem), named
  after where the problem was opened from; when that is the list, it is the list as it was left. On
  the list both are lit, and pressing them does nothing: no move, not even to the same address, so the
  search, the filters and the scroll stay. They and the bar take the address from
  `useListAddress` (`practice/place.ts`), which is read again when the place changes and not when
  only its scroll does. The rules of the old Practice tab (#363, #384: one level up on the list,
  back to the open problem from elsewhere) are gone with `shell/practiceTab.ts` and
  `practice/up.ts`. Nothing here is a route, a CLI command or an MCP tool.

  **Back is unchanged**: Alt+Left and the mouse button go to the screen before, whatever it was.
  `sidebarItems.test.tsx` holds it, with a property test that, after any mix of lists left at any
  filters, problems opened from anywhere and screens visited, every item of the sidebar leads to
  its own screen, and Algorithms to its last tab, the list as it was last left.
- **One place** (`practice/place.ts`), for as long as the page lives: the address's query and the
  list's scroll (with the key of the list it belongs to, so a new set or filter starts at the top).
  `practicePlace`, `rememberPractice`, `setPracticePlace` and `forgetPractice` read, write and clear
  it, and a place is plain data, so that it can be [kept after a restart](#where-you-left-off). The
  screen writes it as it is shown and as it scrolls.
- **The problem left half done** (B2). `problems/lastOpened.ts` keeps the problem last opened, with
  its whole address (a `set` or an origin included) and its title, for as long as the page lives:
  the shell tells it every move to a problem (`visitedProblems`), whatever led there. Going to the
  list does not forget it: it is replaced by the next problem opened, and forgotten when it cannot
  be loaded (it shows its error) or when the data is reset or replaced. While the server says it is
  not solved (`isHalfDone`: any status but `solved`), it is the problem left half done, and it is
  found three ways, with no sidebar item of its own:
  - **On the list** its row is tinted in the chrome's colour (`--mc-color-paper100`, hover
    included) with an **Open** mark after the title: the [action pill](#shared-parts), as Learn's
    Continue is. A long title wraps, and the mark follows its last word.
  - **In [Ctrl K](#the-jump-box)** it comes first when it matches.
  - **On [Today](#today)** Pick up offers to continue it.

  Once it is solved none of the three shows. `useLastOpened` reads it again as it changes;
  `lastOpened`, `rememberOpened` and `forgetOpened` read, write and clear it, and what it holds is
  plain data, so it is [kept after a restart](#where-you-left-off) with the list's place.
  [A problem](#a-problem) comes back as it was left.
- **The timer**: the list starts a problem's timer afresh, any other screen holds it
  (`shell/SolveTimer.tsx`).
- **Topics** are shown in the order the server gives, the main one first, here and in a problem's
  Question tab. The topic filter finds a problem under any of them. Each is a pill; the column cuts
  what does not fit, and the cell's tooltip still holds the whole list. In two lines all are shown.
- **The table draws only the rows in view**; a test holds a keystroke over 1,000 problems under
  16 ms. A row is at least the theme's `ui.row.list` high, and as high as its name and its topics
  need, so its height is only known once it is drawn. `problems/useRowLayout.ts` measures the rows
  drawn, after each draw and when the list's width changes, and `problems/rowLayout.ts` (pure, with
  property tests) places every row from those heights; a row not drawn yet counts as their average.
  When heights turn out other than they counted, the list is scrolled so that **the row at the top of
  the view stays there**: scrolling up from the end, a resize and a new text size do not move it (the
  browser's own `overflow-anchor` is off). The heights are kept, for one width and text size, while
  the page lives, so the list left is found again at the same row.
- **Stars** (`PUT`/`DELETE /api/stars/{slug}`) show at once and are sent one after another for each
  problem; a refused one goes back to what the server last confirmed, with a message. The star in a
  problem's bar is the same state, so a star changes on the row and in the workspace.
- **Keys:** `/` focuses the search (the sidebar's Search opens [the jump
  box](#the-jump-box) instead); Up and Down move the focus through the rows' titles (Up from the
  first goes back to the search); Enter opens the focused row, or the first one from the search.
- **Pick one** is no longer on the screen. `GET /api/pick`, `morecode pick` and the MCP tool stay.

### Reviews

A solved problem comes back after a few days, by [the server's rule](core.md#reviews); the screens
only show what `GET /api/reviews` says, through `reviews.ts`, and work out no date.

- **The Review screen** (`screens/Review.tsx`, its parts in `screens/review/`), `#/review`
  (docs/design/mvp.md, "Review"), reads `GET /api/reviews` when it opens and again when the hidden
  topics switch (`onBlindChange`), waiting for a save in flight (`blindSettled`), and draws, from
  the top: the title with **Start review · 4** (primary, a link to the queue's first row; none when
  nothing is due; the count is `queue`'s; `review/StartReview.tsx`, Today's too),
  **How it works ›**, and the tabs. The page scrolls (`.mc-page`).
  - **How it works** is a button (`aria-expanded`) under the title; open, it shows the explanation
    and a callout of the steps (Solved → Day 1 → Day 3 → Day 7 → Day 30 → Mastered, the last in the
    Easy colours, a list named "The steps"). It is open on a first visit and folded once a first
    review is done (`firstReviewDone` in `screens/review/queue.ts`: a problem past Day 1, that is a
    `step` of 1 or more, or one mastered; a problem missed goes back to Day 1 and cannot be told
    from a first solve, which the queue does not say). The reader's own choice holds for as long
    as the screen is open.
  - **The tabs** are a `tablist` of **Due today**, **Upcoming** and **Mastered**, each with its
    count in the muted colour, over one `tabpanel` named by the current tab. The arrow keys, Home and
    End move between them (the tab in focus is the one with `tabindex=0`).
    Each is a [list](#lists), which says what leaves and what is on a row's second line.
    **Due today** is `queue` (at most five problems, and the decks with cards due, the server's
    order; S11), drawn in a **group per subject** (C2). `DueGroups` (`review/DueGroups.tsx`) takes the
    rows, orders the groups as `GET /api/subjects` does and draws each under a label in Learn's style
    (`mc-learn-label`; `heading` is its level) with its count, "Algorithms · 5 problems"; its child is a
    function that draws the rows of one group, so another screen can give them other columns. The
    rule is in `review/groups.ts` (`dueGroups`, `countOf`, `problemsIn`, `decksIn`): the queue's order
    is kept in a group, a subject with nothing due has none, and with one subject there is no label.
    (Today asks for labels only with several subjects due: `labels="several-due"`.)
    Problems have Problem, Topic, Difficulty, Step and Last solved ("Today", "Yesterday", "3 days
    ago"). Decks (`DeckRow`) have Deck, Due ("3 cards"), Known (Learn's `Bar` and "6 of 14") and Last
    studied, and open their session (`studyAddress`, with `?from=review`). A subject with both due
    has a list of each under its one label.
    With a System design pack installed How it works says what a card does too ("…and go through
    each due card again. A problem moves one step at a time; each card keeps its own day."). With
    one subject the tab is as it was.
    **Upcoming** is `coming`: Problem, Topic, Difficulty, Step and Comes back (`dayLabel`: "Tomorrow",
    the weekday within a week, then the date; late ones say "2 days late"). **Mastered** is
    `mastered`: Problem, Topic, Difficulty and Mastered on (`mastered_on`). The Topic pill is the
    main topic and is left out while topics are [hidden](#hidden-topics).
  - **The step and its tooltip** are the API's `step` and `if_passed`, not worked out: the step goes
    through `reviewStepOf` to the [review step](#shared-parts) (none is drawn for `null`), and in Due
    today its [tooltip](#a-row-that-is-a-link) (`ifPassedTip`) says "Pass and it comes back in 3 days"
    (7, 30) for `next_step`, and "Pass and it is mastered" for `mastered`. A mastered problem that was
    given a date by hand has neither `step` nor `if_passed`, so no step and no tooltip. A mastered problem set to Never is in no tab.
  - **Empty.** Due today says "Nothing to review today. Solve a new problem and it comes back
    tomorrow." with **Find a problem** (to Problems); the other two tabs say what they will hold.
  - **Start review and each row** ([its own link](#a-row-that-is-a-link)) open the problem with
    `?from=review`, where the workspace [starts the review](#a-problem) (an empty editor, as for any due problem). Start opens
    the first due problem; the rows of the other tabs open their problem too. **The arrows
    go along the due ones**: with that origin the workspace's order row reads `GET /api/reviews` and
    walks `today` (Previous and Next, Alt+P and Alt+N, "2 of 4"), and the bar's "‹ Review"
    leads back to it. The list is read when the problem opens and again after an Accepted, which takes the
    problem off it: it then keeps its place among those still due (`keepPlace`), so its arrows lead
    to the problems on either side that are still due, and the next problem's list no longer has it.
  - Changing a date is not here: the [result panel](#after-a-submit) and the CLI do it.
  The sidebar's badge counts the due ones.
- **Start review** is on [Today](#today) too, the same component, not on Problems: it opens the
  queue's first row (the longest overdue). With nothing due there is no button.

### Hidden topics

With **Hide topics until a problem is solved** on ([Settings](#settings)), nothing on a problem that
is not solved says what it is about. The server decides for each problem
([`topics_hidden`](catalog.md#hidden-topics)); the setting itself, read by `blind.ts`, is for what is
about a whole list. The app never says "blind mode".

- **The list.** A hidden row has no topic, in its tooltip and accessible name either. The topic filter
  goes, and a `topic` in the address is ignored. One line says "Topics are hidden." with a link to
  Settings.
- **The order.** The learning path groups problems by topic, which would give them away, so the list
  asks for `sort=path` as ever (the server sends it whatever the setting says) and puts it in order
  itself while topics are hidden: `inListOrder(list, members, hidden)` in `problems/filters.ts`,
  easiest first and then by title. A problem's arrows, "n of m" and the Next button after Accepted
  use the same function over the same list, so they walk the rows in the order the list shows them.
  It does not look at the status, so solving a problem on the way moves none.
- **A problem.** One pill, "Topic hidden" with **Show**, whether it has one topic or four, and no
  Stuck? Reread callout; Alt+W does nothing. A [`wiki:` link](#wiki-pages) in the Markdown of the Question reads
  "[topic hidden]". Show brings all of it back until the problem is left, and does not change the
  setting. Hints and Solution are as ever.
- **A problem that is due** for [review](#reviews) counts as not solved, so its topics are hidden
  again from the day it comes back until it is accepted.
- **When a Submit is accepted** (`onSolved` in `workspace/runs.ts`), the page shows the topics at once
  and the list, if it is open, asks again: a run can end after the user has gone back to it.
- **When the switch is pressed** (`onBlindChange` in `blind.ts`), the screen behind the settings
  follows at once (the quick panel is over it, or, on the page, nothing is): the list, the Review
  screen's topics and an open problem with its place in the set. Of the problem only
  `topics_hidden` is read again, so the editor, the tab and a run stay. Hiding also closes the wiki
  beside it, and hides again what Show had brought back.
- **Learn and a lesson's own pages**, are about topics, not about a
  problem, and hide nothing. A lesson's **Practice this topic** leaves out a problem whose
  `topics_hidden` is set, as being listed there names its topic, and says how many it left out; it
  offers none of them to solve. A problem's **Lesson** tab hides like its Question.

`screens/HiddenTopics.test.tsx` goes over every place an unsolved problem is drawn.

## Where you left off

The app opens on [Today](#today). With the setting `remember_place` on, which is the default, the
list's place, the problem last opened and the tab last open in each subject are also kept across a
restart: a [subject's row](#a-row-per-subject) in the sidebar opens that tab,
[Problems](#problems) opens the list there again, and the problem left half done is found on the list, in Ctrl K
and on Today as before. The setting is the server's, like the others (`GET`/`PATCH /api/settings`,
`morecode config set remember_place off`, the MCP tool `update_settings`), and the switch is **Open
where you left off** in [Settings](#settings), Advanced, Topics and where you start. The place itself is the browser's: it is in
`localStorage` under one key, `morecode.places`, as the split sizes and the theme are, so the server
never sees it and the CLI and MCP have nothing to keep. All of it is in `shell/keptPlaces.ts`.

- **What is kept.** One JSON object: `v` (the version, 3), `opened` (the problem last opened as
  `lastOpened` holds it: its address under `/problems/` with the whole query, so a `?set=` or an
  origin comes back with it, and its title; the `up` an earlier build wrote beside it is not read),
  `tabs` (the place last open in each subject, `{"algorithms": "problems"}`; absent before C9, and
  what is no place is not read) and `practice`
  (the [place](#problems): `search`, the address's query, so the set, filters and topic; and
  `list`, the list's scroll with the key of its list). Each remembering screen says that a place
  changed (`screens/placeChange.ts`); a change is written when it has settled for a quarter of a
  second, and at once when the page is hidden or closed, so scrolling does not write for each pixel.
- **Only version 3 is read** (`readKept`). Versions 1 and 2, which only the nightlies of 16 and 17
  December wrote, are dropped, not converted (B11): such a start opens the list with no filters, and
  the next write is version 3. A version this build does not know is no place at all either.
- **Switch on.** The page learns the setting from `GET /api/settings` at start (the shell reads it,
  as it does the theme) and from the switch. Nothing is written before the start has read what was
  kept (`startedPlaces`): an app opened at `#/` or `#/today`, or at 0.4.0's `#/progress`, which
  leads to Today (`leadsToStart` in `StartPlace.tsx`), restores first; one opened at any other address
  has nothing to restore and writes from then on.
- **Switch off.** Nothing is written, and the key is removed at once, when the switch is turned off
  and at each start that finds it off, also when the CLI or an agent turned it off. The sidebar still
  remembers in memory for as long as the page lives.
- **The start** is `#/`, which is `StartPlace`. It always goes to `#/today`. With nothing kept it goes
  at once. Otherwise it reads the setting (off: nothing is restored), checks the places against the
  packs and fills the memories (`restorePlaces`), and then goes: Problems leads to the list's place,
  with its set, filters, topic and scroll, and Today's Pick up offers the problem left half done.
  The check is `GET /api/sets` and, for the problem, `GET /api/problems/<slug>`. A browser that is
  reloaded at `#/today` (or `#/progress`) has no
  `#/` to go through: the shell restores the same way behind Today and the sidebar is asked again
  when it is done.
- **A place that is gone** is dropped, with no error and no message: a problem that is no longer in
  the packs, or one whose `?set=` is gone, is not remembered (one opened from an older version's
  Roadmap is kept: its `?from=roadmap&…` is no origin, and it opens as one from elsewhere); a list of a set that
  was removed leads to the whole list (no filters, at the top). Storage that holds anything else
  than a place, or cannot be read, or a check that fails, is the same as no place at all. The next
  change writes over it.
- **Not kept**, out of scope: places per area, Today, Review and Learn; the quick panel has no
  switch for it.

## Problem sets

The packs' sets, which are read-only (`pack` names the pack). `problems/sets.ts` holds the requests.

- **The Set filter** on [Problems](#problems), a select: **All**, then each set by its name, from
  `GET /api/sets`. The choice is the `set` parameter of the hash. A picked set is read with
  `GET /api/sets/{id}` (`problems/useSet.ts`), and the table keeps its problems, in the learning
  path's order, with no section titles. The other filters apply inside it, and "Clear filters"
  clears the set too. The set's progress bars, description and difficulty counts are no longer shown
  (the cards of the old menu and header went with #398); `counts` stays in the route.
- **Order** (`inListOrder` in `filters.ts`): the one place the order of a list is worked out, used
  by the table and by a problem's arrows and its Next button (`workspace/setNavigation.ts`, which
  reads `GET /api/problems?sort=path` and the set). It is the learning path's order, narrowed to the
  set's problems, not the set's own; a problem no pack has now is skipped and not counted; the other
  filters and the status never change it.

## Removed screens

The **Roadmap** graph (`#/roadmap/<id>`, and in the nightlies `#/practice?view=roadmap`) and the **Progress**
screen (`#/progress`) were removed in #390, as M1 to M17 of [the plan](../plan.md) decide, and the
old Home, the Wiki screen and the Settings dialog as the redesign's screens took their place. Their
old addresses [redirect](#addresses). The roadmap's routes, `GET /api/roadmaps` and `/api/roadmaps/{id}`, went with
`morecode roadmap` and the MCP tools `list_roadmaps` and `get_roadmap` in #402: the learning path
(`GET /api/path`) is made from the same pack file. `GET /api/stats` stays for the CLI's and MCP's
`stats`, `GET /api/pick` for `morecode pick` and `pick_problem`, and `GET /api/wiki` for
`morecode wiki` and `list_wiki_pages`; the mock serves none of the three, as no screen asks for them.

## A problem

`#/problems/<slug>`: `screens/Workspace.tsx` (its layout keeps the name) with its parts in
`screens/workspace/`. It loads the problem and its draft together
(`GET /api/problems/{slug}`, `/api/drafts/{slug}`); a failure is an error state with Try again.

- **A review starts empty.** When the problem is due and its review not yet started
  (`GET /api/reviews/{slug}`, read with the problem), opening it, from Start, a row, an arrow, the
  Review screen or an address, first sends what the [draft saver](#the-draft-is-never-dropped) still has
  waiting (`sendAll`), then `POST /api/reviews/{slug}/start`, and opens with the draft the server
  answers: the starter code, the old draft now kept [under Not run](#the-submissions-tab). Once
  started, it is not started again, so code typed in the review stays. If what was waiting cannot be
  sent, nothing starts and the draft opens as it is, to start next time; if starting fails, the
  problem opens with its draft and no bar. Only opening the problem starts it: a window left open
  over midnight starts nothing by itself. If the review cannot be read, the problem opens as ever.
- **The review bar** (`ReviewBar.tsx`), over the editor after the sandbox notice and before the
  restore bar: "**Review.** Solved 7 days ago in 18:40.", without the time when the timer had none.
  It is there when the problem was opened in a review that was going on, and stays for the visit,
  Accepted included.
- **As you left it** (`place.ts`). Coming back to the problem you were on, from any screen, finds
  the tab that was open with its scroll position, the unfolded hints, the cursor and where the code
  was scrolled to, and in one column the screen's own scroll; the draft and the last result are kept
  anyway. It is kept for the last problem opened, in the page only: opening another starts afresh.
  A cursor past the end of a draft that got shorter is put at its end, and a scroll position waits
  for what is still loading, until the reader scrolls (`restoreScroll.ts`).
- **Layout.** The problem on the left, over the wiki when it is open, and the code on the right, over
  the console, with [a handle on each boundary](#the-panes). Below 760 px they stack and the screen
  scrolls.
- **The wiki beside it** (`WikiPanel.tsx`): under the problem, in the problem's own column, a
  panel headed **Reading** (a region of that name; it holds one
  page, where the Lesson tab holds the whole lesson) with the page ([`WikiArticle`](#wiki-pages)), its own **Open the lesson** and
  **Close**, and a page area that scrolls. A [`wiki:` link](#wiki-pages) in the
  statement, hints or solution, and Alt+W open it (Alt+W at the page last read beside this problem,
  or at its first); Alt+W and Escape close it, after an open popover, dialog, tooltip or lint panel
  has taken Escape. Opening moves the focus to its heading and closing gives it back; the page and
  its scroll position stay while the problem is open. A `wiki:` link inside it stays in it, at its
  section when it names one; **Open the lesson** opens the page's [lesson](#a-lesson) at its own
  address, `#/learn/<topic>/<part>`, and a modified click on such a link is the browser's, so the
  full page opens as it does anywhere. Every link from a problem to a page writes that address,
  never `#/wiki/<slug>` (`workspace/ProblemPath.tsx` reads `GET /api/path` once for the problem and
  gives the addresses, through `WikiAddressProvider`, and the Lesson tab its topic); a page that no
  lesson shows keeps the wiki's. Below 760 px it stays under the
  problem and above the code, capped at 420 px, and scrolls rather than pushing the code away.
- **Left** (`LeftPane.tsx`): the **order row** above the tabs, only where there is an order, then **Question**, **Hints**, **Lesson**
  and [Submissions](#the-submissions-tab), in a tab list named "Problem" (no icons). A hidden panel
  stays mounted, so its folds are kept. The Question has the title, the statement and the video link,
  then the **Stuck? Reread <topic>** callout (`.mc-ws-stuck`, a button; the `--mc-color-callout-*`
  keys), which opens the Lesson tab at the page it names (the problem's first, `wiki[0]`, which is
  its main topic's overview) and leaves the problem where it is; it is left out while the topics are
  hidden. There is no list of related reading: the lesson holds the pages. **Hints** are one fold each and end with **Solution**, a fold of its own
  (the spec has four tabs): opening it is noted as the Solution tab was. **Lesson**
  (`LessonTab.tsx`) is the [lesson](#a-lesson) of the problem's main topic (`topics[0]`), read from
  `GET /api/path` (read once for the problem, `ProblemPath.tsx`): the title and [facts](#a-lesson) of the part shown (C5; on a part after the
  overview the topic's name is a button over the title, `.mc-ws-lesson-crumb`, that shows the overview
  and takes the focus to the title), **Open the lesson** (to the part shown, on its own screen), its parts as the folded contents, always (buttons with `aria-pressed`: a part has no address
  here; ticks on the parts read; see [a lesson](#a-lesson)), the part's
  page (`LessonPart`) and **Read**. A `wiki:` link in it opens the panel, as on the rest of this
  side. A topic that is not on the path, or has no page, says so; with [topics
  hidden](#hidden-topics) it says "The lesson would say what this problem is about." with **Show**.
- **The bar's problem part** (`BarProblem.tsx`): the name, the difficulty (`mc-bar-easy`,
  `mc-bar-medium` on the warning's soft colours, `mc-bar-hard`), [each topic](#topic-icons) with its
  drawing, the main one (`topics[0]`, the one the learning path counts the problem under) first, on the
  accent's soft background with the accent's text, and the star (the Problems screen's `useStars`,
  "Star <title>", `aria-pressed`, "Could not star …" as an alert). `topics` may be empty. With
  [the topics hidden](#hidden-topics) the pills are one "Topic hidden" with a **Show** button. The
  name is cut only when the bar has no room left (C10), and gives way first, with an ellipsis and the
  whole name in its tooltip, so that the pills stay
  on one row; they wrap only when what the name (2em), the slash and the star leave is too narrow,
  and never below their widest pill.
- **The back and the order row** (`LeftPane.tsx`, `workspace/setNavigation.ts`). A problem has **one
  back**, in the workspace bar, named after where it was opened from, and it goes to the place it
  names (`ProblemBack`: a name, a kind after it, a tooltip, an address): "‹ Problems" from the list
  (a set or All problems, to where that list was last left, filters and scroll included, when it was
  this set) and from nowhere (to the list as it was left), "‹ Review" from Review, "‹ <part> ·
  lesson" from a lesson part. After Accepted the result's second button is that same back, "‹ Back
  to <name>" (`AfterSubmit.tsx`), not Back to Today. The **row under the bar** is only for an order:
  previous, "n of m" and next, for a set or the review queue; with no order, a lesson part, an
  unknown or no origin, it is not drawn. `?set=<id>` picks a set and `?set=` (present and empty) is
  All problems, which follows the whole list. A problem opened from a typed address is in no set. A
  set that does not exist or does not hold this problem has no row and no error, and its back is the
  list. The arrows follow [the list's order](#problem-sets), whatever the filters and status
  say; a problem no pack has now is skipped and not counted. At the first problem previous is off,
  at the last next is off; an off arrow can still be reached with the keyboard and its name and
  tooltip say why. An arrow's name and tooltip are "Next: <title> (Alt+N)" and "Previous: <title>
  (Alt+P)". **Alt+N** and **Alt+P** do the same wherever the focus is, the editor included, caught
  before the editor as Alt+W is, and do nothing at an end or where there is no row. Each arrow adds a
  history entry. Moving flushes the draft through `drafts.ts` before the next problem opens, a Run or
  Submit under way carries on (`runs.ts`) and is shown when the problem is opened again, and the
  [timer](#the-timer) resets as leaving a problem does. The paused timer's **Back to <title>**, on
  Learn and a lesson, keeps the set or the origin.
- **Origins** (`problems/origin.ts`, read in one place, `readOrigin`, and written by `problemPath`):
  a problem opened from somewhere other than a set says so in its address, as a plain query string:
  `?from=wiki&page=<slug>`
  (a lesson's Practice this topic, at the part shown, and a wiki page's Problems; the bar says "‹
  Hash map lookup · lesson", and the back goes to the part's own address, `#/learn/<topic>/<part>`,
  read from `GET /api/path`; a page no lesson shows goes to `#/wiki/<slug>`) and
  `?from=review` (Start review and the due rows, on Today and on Review). With a `set` in the address the set wins; an unknown `from`, or one without what it
  needs, is no origin, and so are the `?from=roadmap&…` the removed Roadmap's topic panel wrote
  (#402) and the `?from=progress` of the removed Progress screen. `useProblemSetNav` takes the
  origin as well and gives the back, and the order where there is one:
  - a **review** ("‹ Review", back to the [Review screen](#reviews)): the position and the arrows
    (Alt+P, Alt+N) go along the problems due today, in the order that screen has them, read with
    `GET /api/reviews`; a problem that is not among them, or a queue that cannot be read, keeps the
    way back and has no arrows; Accepted says nothing more of the order (a review has its own);
  - a **lesson** ("‹ <part title> · lesson", back to its part) has no order of its own: no row,
    no arrows or Alt+N and Alt+P, and Accepted says nothing more.
  The arrows keep the origin in the address. What the sidebar lights does not depend on the
  origin. `Origins.test.tsx` holds each origin: the one back, its address and the row.
- **Markdown** (`Markdown.tsx`): GFM, no raw HTML. Nothing is fetched: only a `data:` image is drawn,
  whether written in the text or one of the [pack's](content.md#images), found by its path in the
  problem's `images`. An image online is a link, any other shows its alternative text. A
  [`wiki:` link](#wiki-pages) opens that page in [the panel](#a-problem), and web links open outside it;
  any other link does nothing, as the hash holds the app's route. The video is a link with the
  problem's title, and plain text while the browser says it is offline.
- **Actions** (`CodePane.tsx`, in the bar's second slot): [the timer](#the-timer), Reset (its icon alone,
  `.mc-bar-icon`, 32 px wide, named by `aria-label` and `title`; it asks
  first, in line: "Replace your code with the starter code?" with **Reset code** and **Cancel**), Run
  and Submit, the primary button, with no icon. The [console](#the-console) is under the editor. The
  save state ("Saved", "Saving…", "Not saved: …" with **Retry now**, a status region) and **Format**
  (Ctrl/Cmd+S) are in the editor's status line, after the gap.
- **Editor** (`CodeEditor.tsx`): CodeMirror 6, its looks in `editorTheme.ts` from `--mc-*` variables.
  Its [keys](#editor-keys) are VS Code's, and its [completion list](#completion) offers names
  offline, with no type inference. No label names the language. A test holds a keystroke in
  300 lines under 16 ms. The **status line** under it says "Python 3", the cursor's line and column
  and the indentation, then the save state and Format, and the [code's size](#text-sizes) between −
  and +; a press on the size goes back to the default. A change of size keeps the line at the top of the view where it is.
- **Lint** is `POST /api/lint` 400 ms after the typing stops; only a `safe` fix is offered
  (`diagnostics.ts`), in the tooltip and in the panel (Ctrl+Shift+M, F8 steps through). **Format**,
  from the button or Ctrl/Cmd+S, replaces the code unless it was typed in meanwhile.
- **Restored code** (`RestoreBar.tsx`) is the bar over the editor after **Put this code in the
  editor** in [the Submissions tab](#the-submissions-tab): "Your code from 7 December is back.",
  with **Undo** and Close, and announced as a status region. The date is the submission's, as
  `formatRestored` writes dates: long day and month, with the year when it is another one and the
  time when it is from today. It stays until closed, Undo is pressed, or the problem is left; below
  760 px it is brought into view. The code goes into the editor at once, with `EditorHandle.replace`,
  and becomes the draft, saved like anything typed. Restoring is one step in the editor's history,
  and so is Undo: Undo puts back exactly the code from before the restore, also when something was
  typed after it, and closes the bar, and Ctrl+Z brings back what Undo took away. Restoring a second
  submission while the bar is there replaces it, and its Undo goes back to just before the second.
  No submission, status or timer changes, and a run under way keeps the code it started with.

### The panes

`ResizeHandle.tsx` is the one handle, a 9 px band with a grip, for the three boundaries:

| Boundary | Sizes | Default | `localStorage` |
|---|---|---|---|
| The problem and the code | the problem's column | 44 %: at 1280 px the bar is on one row | `morecode.workspace.split` |
| The problem and the wiki | the wiki, when it is open | 58 % | `morecode.workspace.wiki` |
| The editor and the console | the console, when it is open | 50 % | `morecode.workspace.console` |

It is dragged, or moved with the arrows (2 % a press, 10 % with Shift), Home and End; a double click
goes back to the default. It is a `separator` that can be focused, and its value is the pane's share in
percent, with how far it can go now. Dragging selects no text and leaves the focus where it was.

**The smallest sizes are the panes' `min-width` and `min-height` in the stylesheet**, in pixels that
grow with the [text](#text-sizes), and the handle reads them from there:

| Pane | 100 % text | 150 % text |
|---|---|---|
| The code, wide: its header stays within two rows | 380 px | 490 px |
| The problem, wide: its tabs stay within two rows | 240 px | 305 px |
| The editor, high, over its status line | 100 px | 100 px |
| The problem, the wiki and the console, high | 120 px | 180 px |

Where both widths do not fit (under 805 px at 150 %), the code keeps its own. What is saved is the size
that was picked: a smaller window limits what is shown, and a larger one brings it back.

In one column only the wiki has a handle, as the rest is as high as what is in it.
`desktop/e2e/resize.mjs` holds all this in Chrome ([desktop.md](desktop.md#the-end-to-end-test)). A
control added to a pane's bar can need a larger smallest size: that test says so.

### Editor keys

`editorKeys.ts` puts VS Code's Linux keys before CodeMirror's default keymap, for Linux and Windows
only: a Mac keeps CodeMirror's.

| Keys | What they do |
|---|---|
| Ctrl+←/→, with Shift to select | By word, as VS Code finds them: a run of letters, digits and `_`, or of punctuation. A lone mark next to a word is passed over (`(self` is one press) |
| Ctrl+Backspace, Ctrl+Delete | Delete by word; two or more spaces go on their own |
| Ctrl+D, Ctrl+Shift+L | Add the next occurrence; take them all |
| Ctrl+Shift+↑/↓, Ctrl+Alt+↑/↓ | Add a cursor above or below; so do Alt+click and Ctrl+click |
| Ctrl+L | Select the line, and one more with each press |
| Ctrl+Shift+K | Delete the line |
| Alt+↑/↓ | Move the line |
| Shift+Alt+↑/↓, Ctrl+Shift+Alt+↑/↓ | Copy the line |
| Ctrl+/, Ctrl+[, Ctrl+] | Comment, outdent, indent |
| Ctrl+↑/↓ | Scroll by a line |
| Ctrl+Home/End | Go to the start or the end of the code |
| Tab, Shift+Tab | Spaces up to the next stop at the cursor, or indent and outdent what is selected. Escape, then Tab, leaves the editor |

The app's own shortcuts come first: Ctrl+Enter and Ctrl+Shift+Enter [run and submit](#run-and-submit)
and so insert no line, Ctrl+S formats, Alt+W is the [wiki panel's](#a-problem), Alt+N and Alt+P go to
the next and previous problem of [the order row](#a-problem), and Ctrl with +, − and 0 sets the
[text size](#text-sizes). Alt+Left and Alt+Right are the
exception the other way: with the focus in the editor they stay its own, and the app's
[Back and Forward](#back-and-forward) leaves them to it.

### Completion

`autocomplete.ts` draws a list while a name is typed, after a prelude module's dot, or with
Ctrl+Space. It is offline and has no type inference: no list opens after the dot of a variable not
named `self.` (`nums.`), and nothing opens in a string or a comment. What it offers:

- **Names in scope:** variables, parameters, functions and classes, from CodeMirror's Python
  language support; after `self.` the enclosing class's own methods and the attributes its code
  assigns to `self`.
- **Python's keywords and builtins.** The stock snippets are left out: their class template
  over-indents a method's body with 4-space indentation, so keywords complete as plain words.
- **The judge's prelude:** the names `PRELUDE` in `harness.py` defines without an import
  (`Counter`, `deque`, `heappush`, `bisect_left`, `inf`, the `typing` names, the modules), and
  `ListNode`, `TreeNode` and `Node` where the problem's signature uses them (`Node` for
  `RandomListNode` and `GraphNode`).
- **Members after a standard module's dot:** `bisect.`, `collections.`, `functools.`, `heapq.`,
  `itertools.`, `math.`, `operator.`, `random.`, `re.` and `string.`, offering that module's
  `__all__` (or its public names when it has none) and nothing else.

`ui/scripts/completions.test.mjs` runs `harness.py`'s prelude on the bundled Python and fails when
the names, keywords or module members differ from the lists in `autocomplete.ts`.

| Keys | What they do |
|---|---|
| Typing a name, or a module's dot | Opens the list. Up/Down (and PageUp/PageDown) move, Enter or Tab accepts, Escape closes it. When the selected name is the word already typed (`pass`), Enter starts a new line and Tab indents |
| Ctrl+Space | Opens the list without typing (after a name, a prelude module's dot or `self.`) |
| Ctrl+Enter, Ctrl+Shift+Enter | Still [run and submit](#run-and-submit) with the list open, and accept nothing |

Escape closes the list first, leaving the [wiki panel](#a-problem) and find panel open. With no
list open, Escape then Tab still leaves the editor, every key in the [editor keys](#editor-keys)
table does what it did, and Tab indents. The list is a card in the theme's `--mc-*` variables, in
the code's font and `--ws-code` size, with the selected row on `accentSoft`; `scripts/themes.test.mjs`
holds every theme's contrast for it.

**Find, replace and go to line** (`find.ts` for what is open and the keys, `FindPanel.tsx` for how it
looks) share one place, a card in the editor's top right corner, and one is open at a time.
CodeMirror keeps the place above the code, so the code moves down and no line is under the card.

| Keys | What they do |
|---|---|
| Ctrl+F | Find, starting with the selection or the word at the cursor. The first match from the cursor on is selected as it is typed |
| Ctrl+H (a Mac's Cmd+Alt+F) | Find and replace. Enter replaces the selected match, Ctrl+Alt+Enter all of them, as one step to undo |
| Enter, Shift+Enter; F3, Shift+F3 | The next match, the one before. F3 works with the card closed too |
| Alt+C, Alt+R | Match case, regular expression (`$1` in the replacement is then a group). Whole word has a button only: Alt+W is the wiki panel's |
| Ctrl+G | Go to a line, or `12:5` for a column. The line is shown as it is typed, Enter goes there |
| Escape | Closes the card, and after Ctrl+G scrolls back. The wiki panel stays open: it takes the next Escape |

Matches are counted up to 999. A match is the theme's warning colour mixed into the card, stronger
for the selected one, whose code is in the ink's colour (`MATCH_WARNING` and `CURRENT_MATCH_WARNING`
in `editorTheme.ts`); `ui/scripts/themes.test.mjs` holds every theme to a contrast the code can be
read with.

**The selection** is the theme's accent mixed into the card (`SELECTION_ACCENT` in `editorTheme.ts`;
`accentSoft` cannot be told from the card), and `scripts/themes.test.mjs` holds every theme to a
contrast for it and for the code on it. The current line's tint is drawn over the selection, so it is
left out while anything is selected. The e2e run reads the painted pixels in both themes.

### Run and Submit

**Run** (Ctrl/Cmd+Enter) is `POST /api/runs`, **Submit** (Ctrl/Cmd+Shift+Enter) is
`POST /api/submissions`, both with the editor's code. The shortcuts are caught on the window before
the editor sees them, as CodeMirror would add a line. The run is followed with
`GET /api/runs/{id}/events` ([api.md](api.md#events)).

After an Accepted Submit the Result tab has, in this order: the verdict and "3 of 3 cases passed ·
solved in 18:04" (the time only when the timer had one), what the time is next to the best ("Your
first timed solve.", "A new best: it was 01:30.", "Your best is 01:02.", or "The timer was not
running, so no time was saved."), the comparison card, the review row and the after-submit line
(`AfterSubmit.tsx`). Any other run keeps "Run · 2 of 5 cases correct · …" and has no review row.

The after-submit line says where the problem leaves you: "**Arrays & Hashing** 3 of 5 solved" and
"**Streak** 7 days, up from 6" ("up from" only when the streak grew), then **Next: <title>**, the
primary button, and the problem's [one back](#a-problem), "‹ Back to Fixed window", "‹ Back to
Review" or "‹ Back to Problems", named after where it was opened from. The scope is the set or the
topic the problem was opened from (`setProgress`), and otherwise the topic of `GET /api/path` that
holds it (`afterSubmit.ts`, `topicProgress`); Next is the first unsolved problem after this one,
round to the start, with no button when all are solved. The streak is `GET /api/activity` read when
the Submit starts (`noteStreak`) and again after it, so "up from" is the difference. In a review the
line says "2 more to review today", and **Next** is the first left of today's queue, in the place of
the topic's; with none left "No more reviews today."

After any accepted Submit, `ReviewDate.tsx` reads the problem's review again and draws a row: the
repeat icon, a status sentence and a **When it comes back** select. The sentence says "Comes back
for review **tomorrow**, Friday 18 December, because the solution was opened. Then on day 3, 7 and
30." (`formatWeekdayDay` and `thenLine` in `reviews.ts`: the year after the month when it is not
this one, with no comma; "Pass it and it is mastered." at the last step), "Mastered. It
does not come back for review." at the end of the steps, and "It does not come back for review: you
chose Don't review." The select has Tomorrow, In 3 days and Don't review (`PUT /api/reviews/{slug}`
with `1d`, `3d`, `never`), the current choice when it is none of these (In 7 days, Mastered), and
The app's choice (`auto`) once a date was set by hand. The sentence changes at once and goes back,
with "Could not change the date: …", if the server refuses.

`runs.ts` keeps one `RunSession` for each problem for as long as the page lives, so leaving the
problem neither stops the run nor loses its answer. Its `apply` is the whole state machine: `starting`,
`queued` (with the place in the queue, from 1), `running`, `finished`. Two ways out of it:

- `refused`: the run was never queued, or the server no longer has it. **Try again** runs the code
  as it is then.
- `lost`: the stream broke or ended before `finished` (an outage; the desktop app answers
  `server_unreachable`). **Reconnect** reads it again from the first event, which `apply` takes
  without repeating a case.

While a run is under way Run and Submit are off, and **Cancel run** (`DELETE /api/runs/{id}`) is
beside its progress. Pressed before the server has answered with an id, it is sent when it does.

### The console

`Console.tsx` is folded away until a run. Its bar is a tab list named "Console", **Test cases** then
**Result** (a press on the one that is open folds the console again), with two views:

- **Result:** the verdict and the cases that were correct; a Run's runtime and memory ("< 0.1 MB" for
  what the judge counts as next to nothing); a syntax or load error, anything printed outside the cases, and a tab
  for each case (the first failing one is open). A case (`CaseView.tsx`) shows its input, output,
  expected value, stdout, stderr and traceback; a wrong answer's message only where the two values
  do not explain it (a custom checker, or no expected value), as the CLI does. **Diff** compares the
  expected value with the output, one element to a line (`diff.ts`).
  For a Submit judged next to the reference (`finished.comparison`), `Comparison.tsx` adds a card
  with two rows, CPU time and memory, each with a bar for the solution and one for the reference, the
  ratio or the difference, and the limit when it was not accepted. Above it, "Works, but too slow"
  and its siblings say that the logic is right and what it costs too much of; an accepted one that
  takes over ten times as long gets a tip; one the time limit stopped says how far it got, and never
  that it works. Those open on their slowest case, marked with a clock, and have **Show a hint**,
  which opens the first hint on the problem's side. While it runs, the `step` events say "Running
  the reference…", "Running your solution: 12 of 48 cases done" and "Comparing the two…".
- **Test cases** (`CasesEditor.tsx`): a tab list named "Cases to try": **Case 1** to **Case k**, the
  examples, read-only; **Case k+1 (yours)**, the user's own, each with a form to save, discard or
  delete (**Delete test case N**); and **Add case**, a form with one JSON value for each parameter and
  an expected value that may be left empty. There is no route to change a case, so an edit adds the
  new one and deletes the old one: it moves to the end of the list. The note under it says "Run
  checks these N cases. Submit checks all M.", M being `case_count` of `GET /api/problems/{slug}`.

**Keep as test case** on a failing case that is not already one of the user's is
`POST /api/problems/{slug}/cases` with `{submission, index}`, or with the values for a run that is
not in the history. The next Run includes it. `customCases.ts` holds the list for the console and the
Submissions tab.

### The Submissions tab

Above the list, **Solve times** (`SolveTimes.tsx`) reads `GET /api/problems/{slug}/solve-times` in
the same two places as the history: each time the tab is shown and when a run ends, so a new Accepted
Submit with a time appears without a reload. It says how many solves the timer recorded and the best
("Solved 4 times with the timer. Your best is 12:34."), then one row for each time, oldest first: the
date, a bar 14 px high whose length is the time against the longest, and the time in the mono font.
The best bar is the success colour and its time is followed by "best", so colour is not the only
mark; each row is one list item read as "2 November 2026, 18 minutes 8 seconds, best". Above ten, it
shows the newest ten, the best even when it is older, and **Show all N**; with none, one line says
how to get a time, and if the route fails the history still shows.

`Submissions.tsx` reads `GET /api/submissions?slug=` each time the tab is shown and when a run ends:
the newest 100 Runs and Submits, with verdict, cases, CPU time, memory and when, under a
**Submissions** heading. Opening one (`GET /api/submissions/{id}`) shows a read-only line diff of
what putting its code in the editor will do: red (−) is in the editor now and goes, green (+) comes
back with the submission's code, and the line says "− is in your editor now, + comes back with this
code." On the same line as **All submissions**, above that comparison, **Put this code in the
editor** is there for every Run and Submit, accepted or not; it is off while the code is the same as
the draft, when "It is the same as your draft." stays. The detail also shows its error where no case
ran, and its failing cases, which can be kept. Under the list, two bars compare the fastest accepted
Submit with the reference solution on this machine (`ref_ratio`).

**Not run** rows (`GET /api/not-run?slug=`) are the drafts a review kept, never run: they are in the
list by date with the rest, with no cases, CPU time or memory, and open as a submission does
(`GET /api/not-run/{id}`), with the comparison and **Put this code in the editor**. The list is read
again on the way back from a detail, so a draft Put back kept is there.

**Struggles.** Before Accepted, in a review and in a first solve, opening a hint (by a click or **Show
a hint**), opening the Solution fold in Hints, and opening a Run, Submit or Not run row are noted with
`POST /api/reviews/{slug}/opened`; the server decides which make the solve a struggle, which brings
the problem back to day 1. A failed note is silent. Only what the user does is noted: a tab or fold
brought back as it was left is not. In a review with older code in the list, one line above it says
"Opening older code now sends this problem back to day 1." until such code is opened.

### The draft is never dropped

`drafts.ts` keeps one `DraftSaver` for each problem for as long as the page lives:

- A change is sent 500 ms after the typing stops, one request at a time, and at once when the window
  is hidden, the problem is left or the page closes.
- A failed save is sent again after 1, 2, 4, then every 8 s, whether or not the problem is still on
  screen; the status line says "Not saved" with **Retry now**. A refusal that would only be repeated
  (such as `too_large`) waits for the next edit.
- What the server does not have yet is also kept in `localStorage` (`morecode.draft.<slug>`), for a
  window closed before it could be sent. At the next visit it wins over the server's draft, unless
  that draft was changed since by another client (the CLI, MCP). In the desktop app the page's origin
  is always `morecode://app`; a browser on another port does not see it, and has only the request
  sent as the page closed.
- Reset is `DELETE /api/drafts/{slug}`, through the same queue. In the editor it can be undone.
- Moving to the next or previous problem sends what is waiting before the next problem opens, so an
  edit typed just before Alt+N or Alt+P is there on the way back.
- Restoring an old submission ([A problem](#a-problem)) and its Undo save through the same saver,
  so they are written, backed up and retried like typing.
  **Put this code in the editor** is sent at once with `keep_current`, after anything typed before
  it that was not sent yet, so a draft that was never run is kept under Not run and not lost; typing
  over it before it is sent still keeps that draft.
- Before a review starts ([A problem](#a-problem)), `sendAll` sends what is waiting, from the editor
  or only from `localStorage`, and says whether the server has it all; if not, the review does not
  start, so the start never empties code the server has not kept.

### The timer

`src/solveTimer.ts` is the state machine, apart from React, with the clock injected;
`shell/SolveTimer.tsx` holds one timer above the routes, so it outlives the problem screen while
another screen holds it, and `workspace/Timer.tsx` draws the bar's group and the zero strip. Opening
a problem starts nothing: the timer starts by its play button, or on the first change to the code
([below](#the-timer-starts-on-the-first-change-to-the-code)). The timer counts with the difference between two `performance.now()`
readings, never by adding up ticks: a throttled hidden window loses no time, and the clock that
does not run while the machine sleeps counts no sleep. A countdown that reached zero while hidden
is at zero with the time it had there when it is seen again.

The bar's group, before Reset, Run and Submit: play or pause ("Start the timer" /
"Pause the timer"), the time (`role="timer"`, named "Solve timer", `00:00` first and `h:mm:ss`
from an hour), **Reset the timer** once there is a time on it, and the down arrow ("Timer options",
`aria-expanded`) that opens the popup. The timer is a mono pill in the Not started colours: quiet at rest, running has its time in the accent;
a countdown at zero the warning's colours; an Accepted submission the success colours, with a
check for **Start again**. The popup (270 px, under the bar, right aligned) switches
Stopwatch | Countdown. A stopwatch counts up until it is paused or an Accepted Submit freezes it;
a countdown runs from 15, 25, 45 or a number from 1 to 600 minutes and shows what is left. Changing
the mode or the minutes resets the timer; Escape or a click elsewhere closes it. At zero a
countdown stops, and a strip under the bar in the warning colours says `Time's up: 25 minutes.`
with **5 more minutes** (the countdown grows and runs again), **Keep counting** (a stopwatch
onwards from the total elapsed) and **Reset**. The code is never locked.

Submit sends the timer's elapsed whole seconds as `elapsed_seconds` when it has any time on it,
and freezes the value at the press, not when the judge answers. The best is read before the new
time is sent, so an Accepted Submit says "solved in 14:02" beside the cases and then "Your first
timed solve.", "A new best: it was 18:08." or "Your best is 12:30."; one with no timer time says the
timer was not running, so no time was saved. Any other verdict leaves the
timer as it was, still running.

#### The timer starts on the first change to the code

With the setting `timer_on_typing` on, which is the default, the first change the reader makes to the
code of the open problem starts a timer that has not been started (decision B8 of
[the UI baseline](../plan.md#the-ui-baseline-agreed-2026-12-18)). `CodePane`'s `onChange` calls
`timer.typed(slug)`, which is `typed` in `solveTimer.ts`: it starts a timer only while its `phase` is
`idle` and its `screen` and `slug` are this problem's, so nothing else is touched. One that runs, one
paused (by hand, or held while another screen was open), a countdown at zero and an Accepted time are
left as they are: **pausing by hand is respected**, and typing after an Accepted Submit starts no new
run. A timer emptied by **Reset the timer** is idle again, and the next change starts it. A countdown
starts from its full length, as it does from the button. It is the same start as the play button's,
so the time shows in the accent colour while it runs.

What counts is what the reader does in the editor: typing, paste, cut, delete, and Ctrl+Z. What the
page itself puts in the editor does not: **Reset code** replaces silently (`replace(…, true)`, which
`onChange` never hears), and Format and a restored submission's code (and its **Undo**) go through
`putInEditor` in `CodePane.tsx`, which marks the change as not the reader's. Opening a problem, a
review emptying the editor and loading the draft are not changes either: they never reach `onChange`.
Another problem is another `ProblemWorkspace` (`key={slug}`) and `visit` resets the timer, so a
started timer is not carried over.

The switch is **Start the timer when I type** in [Settings](#settings), Advanced, Timer. The setting
is the server's, like the others (`GET`/`PATCH /api/settings`, `morecode config set timer_on_typing
off`, the MCP tool `update_settings`, key `timer_on_typing`, on until set). `timerOnTyping.ts` holds
what the page last heard from the server, per API, as `keptPlaces.ts` does for `remember_place`: the
Shell reads it at the start and `useDataChange` again after Reset or Import, and the Settings switch
saves it (`saveTimerOnTyping`). Before the server has answered it is on, the default.

**The timer waits for you.** Leaving a problem for any other screen (Today, Review, Learn, a lesson,
any added later) pauses it, and back on the same problem the time is still paused and does not resume by
itself. The list of problems and another problem reset it, from wherever they are reached. A
countdown at zero is kept the same way, and still asks what to do when the reader is back. The
wiki panel that a problem may show is not a screen: the timer goes on. [Settings](#settings) is one, so the timer pauses there.

Learn and a lesson say that they hold a time: `wiki/WikiTimer.tsx` shows above the page, on the
accent's soft background, `Timer paused at 12:34.` with **Back to <problem title>**, which leads to
the problem's address as it was left, its set included, as Today's [Continue](#today) does. Today
says the time too ("12:31 on its clock"). Going through the list resets it, so the way back to a
held time is Continue, Back to <title> or Back, not Problems.

## Learn

`#/learn`: `screens/Learn.tsx` (M9, M10, C6; `docs/design/mvp.md`, "Learn"), the whole of
`GET /api/path` ([api.md](api.md)) in one page that scrolls (`.mc-page`), read together with
`GET /api/decks` and `GET /api/quizzes` of its subject, which say which parts have cards or a quiz of
their own (`useLearn` in `screens/learn/folds.ts`). `screens/learn/path.ts` has what Learn and a
lesson ask of the path (`usePath`, `lessonOf`, `partPath`, `groupsOf`, `nextUnsolved`, with property
tests); the server decides every state, and nothing here counts one.

- **The head**: **Learn** (B7), "20 topics, easiest first. Start with any one: read its lesson, then solve its
  problems." (B13: the order is the roadmap's, easiest first, a suggestion; a learner may start
  with any topic, so no topic has a number), and a 240 px bar in the action colour with "3 of 20 topics done" (`done` of `total`).
- **The groups**: the path's topics in its order, cut into runs of the same `group` (`groupsOf`), each
  a heading in the label style over a list; a path without groups is one list with no heading,
  and a group that holds one topic of its own name draws none (`repeatsTopic`, C6).
- **A row** (40 px, a link to the topic's [lesson](#a-lesson)): the 16 px
  [status dot](#shared-parts), with no number, whose accessible name is the state (B6: the row has no
  chip to say it again); the name (500, 600 for the path's `current`, whose row is on the row-hover fill and
  is `aria-current="step"`); "8 min read" (nothing for a topic with no page); a 60 px bar in the
  progress colour with "2 of 5 solved", or "No problems".
- **Continue** (B14): the current topic, the one in progress worked on last
  ([core.md](core.md#the-current-topic)), has a **Continue** [action pill](#shared-parts) right
  after its name (`.mc-learn-title` holds the two), so exactly one row has it, and none when every
  topic is done (`current` is null). The server decides which; Learn only draws it.
- **A topic folds open into its parts** (C6) when two or more of its lesson's parts have cards or a
  quiz of their own (`foldsInto`, the test of a [deck](#cards--quizzes)). None of Algorithms' has, so
  its Learn has none of this. The topic's row (`FoldingRow`, `.mc-learn-folding`) is then not one
  link: a chevron before the name (`.mc-learn-chevron`, a button with `aria-expanded`, "Show the
  parts of Foundations") lies over the name's link, which covers the rest of the row, and "11 parts"
  follows the name. Open, an `ol` ("The parts of Foundations") has a row per part (`LessonPartRow`,
  `.mc-learn-part`), a link to the part's address (`partPath`): the dot, done when the part is read;
  its name, indented 26 px; its `minutes`; and the bar with "4 of 5 known", or "5 cards" while none
  of them was answered, from the deck's part. A part with no cards has nothing there.
- **Continue in an open topic** (`continueIn`) is on its first part not read, whose row then has the
  fill and is the `aria-current="step"`, in place of the topic's row, whose name stays 600
  (`data-within`). Folded, or with every part read
  and only cards left, it is on the topic's row.
- **Which topics are open** is the `open_topics` setting (`openTopics.ts`, kept as `open_decks` is): a
  list of `<subject>/<topic>` saved with `PATCH /api/settings`, read at the start and after a reset or
  restore. It is null until a topic is opened or folded, and the current topic is then the one
  open; the first press saves what is on screen, with that change. An empty list is every topic
  folded, the current one too.
- **The words** (`lede`): where a topic folds open, the head counts parts, "4 topics in 14 parts,
  easiest first. Start with any one: read a part, then study its cards." and "**6** of 11 parts read"
  (`partsRead`, over every lesson of the path). One topic is "1 topic", with no order to start in.
- No path (none in any pack) is an empty state; a failed read, an error with Try again. The
  [paused timer](#the-timer) shows above it all.

**System design's Learn** (`#/sd/learn`, S5) is this screen, `<Learn subject="system-design" />`:
`usePath(subject)` reads `GET /api/path?subject=system-design` (Algorithms' read has no query, as
before), `lessonPath` and `partPath` take the subject for their addresses, and what differs is said in
one place each: "…then study its
cards." in the lede, topics that fold open into their parts (C6), and **"2 of 6 known"** where Algorithms says "2 of 6 solved" (`knownOf` in
`learn/path.ts`; "No cards yet" for a topic with no deck): the cards of its deck whose last answer
was right, the path's `known` of `cards`; a lesson's facts say "2 of 6 cards known" on its overview. The mock API
gives the sample pack's decks and answers them (`api/mockCards.ts`; `createMockApi({ cards })` says
where they stand at the start, and the dev server seeds two). The groups, the plain dots, easiest first and Continue are the server's
and the same. **Cards & quizzes** is its subject's other place, [below](#cards--quizzes).

## Cards & quizzes

`#/cards`: `screens/Cards.tsx` (S9, C4; `docs/design/mvp.md`, "System design"), System design's
counterpart of Problems and the second tab of [its page](#a-subjects-page): a line, and one list. The
parts are in `screens/cards/`, so that another page can show the list without the screen:

- **`useCards(subject)`** (`useCards.ts`) reads three routes together,
  `GET /api/path?subject=…` (each topic's `cards`, `known` and `due`, in Learn's order),
  `GET /api/decks?subject=…` (each deck's `parts`, P5) and `GET /api/quizzes?subject=…` (each quiz's
  `part`, best score and `passed`), and gives the `rows` and the `totals`.
- **`<CardsList subject rows at />`** (`CardsList.tsx`) is the list. `at` is the slug of the topic to
  open it at, or null.
- **`topicRows`** (`cards.ts`, with unit tests) decides which rows there are, and `studyOf`,
  `studyOfPart` and `quizAddress` where they lead. Nothing counts a state: the server does.

What is on the page:

- **The head**: the line "**6** of 17 cards known · **1** of 2 quizzes passed" and, at its right, the
  primary **Study the N due**, where N is every card due in the subject; it is not drawn when nothing
  is.
- **A topic's row**, for each topic with cards or a quiz, in the path's order: a 16 px
  [status dot](#shared-parts) over its cards (done when every card is known, in progress when one was
  answered, not started otherwise), the name, "10 parts" in muted 13 px, Learn's bar with "12 of 50"
  ("50 cards" while none was answered), "2 of 10 passed", and a "15 due" pill in the action colours.
- **It folds open into its parts** (P5), as a topic of [Learn](#learn) does: a chevron before its name
  (a button, `aria-expanded`, "Show the parts of Foundations"), then a row per part that has cards or a
  quiz, indented, in the lesson's order (a part not in the lesson after those). A card with no part is
  counted in the topic's row only.
- **A part's row** has the same columns over its cards, and its quiz: the one whose `part` it is, as
  under a lesson's part. The mark is a done dot when it is passed, else the empty ring, with the best
  score once it was taken ("5 of 5"); the dot's name and the link's tooltip say "Passed", "Not passed
  yet" or "Not taken".
- **A quiz with a row of its own** comes after the parts: one that belongs to no part, and a part's
  second one, so that every quiz can be opened from the list. A topic with fewer than two parts is one
  row with no fold, its one quiz in its Quiz cell; with several it folds into them ("2 quizzes").
- **Where a row leads**: a row is [its own link](#a-row-that-is-a-link), to its cards: `studyAddress`
  over the due ones, or over every card (`?all=1`) when none is due, as the server refuses a session of
  due cards when there are none (`nothing_due`); a part's holds only the part's cards (`?part=`). Its
  Quiz cell is a second link, to `quizAddress`. Where there are no cards the row itself opens the quiz,
  and has no dot and no second link; a topic with several quizzes and no cards opens nothing, it only
  folds. Each address carries `?from=cards` (`cards/origin.ts`), so the full-screen screen can name its
  back "Cards & quizzes" (S10).
- **Which topics are open** is the `open_decks` setting (`openDecks.ts`): a list of `<subject>/<topic>` saved with `PATCH /api/settings`, read at the start and after a
  reset or restore, so it survives a restart and follows the user's data. It is not Learn's
  `open_topics`.
- **Opened at a topic** (C4): `cardsAt(topic)`, `#/cards?topic=<slug>`. The visit opens the topic once, as
  a press on its chevron does, so it is remembered too, and brings its rows into view: all of them when
  they fit, else from the topic's own. Folded after that, it stays folded until the link is followed
  again. A slug the list does not have changes nothing.
- **Study the N due** opens the subject's session, `studyDueAddress` (`#/study/system-design`,
  `POST /api/card-sessions`): every due card of the subject across its decks, so it holds the N the
  button counts.
- An empty list says so; no path in the pack is an empty state; a failed read, an error with Try again.
  The table is a [list](#lists) from which no column leaves, in two lines in a narrow window, with
  "known", "Quiz" and "quizzes" in words there (`mc-list-word`); neither the list nor the window
  scrolls sideways (`desktop/e2e/layout.mjs`).

## A lesson

`#/learn/<topic>` and `#/learn/<topic>/<part>`: `screens/Lesson.tsx` (M8; `docs/design/mvp.md`, "A
lesson"), at most 760 px wide, with its parts in `screens/learn/`. `<topic>` is the path's `slug` and
`<part>` a wiki page's: the lesson's first part (its overview) is at the lesson's own address, every
other part at its own (`partPath`). From the top:

- The [paused timer](#the-timer) when there is one, and the breadcrumb "Algorithms /
  Two Pointers" (`nav` "Breadcrumb", the first part the subject, a link to its Learn tab, `#/learn`). On a part after the first the
  topic is a link too, to the lesson's overview, as the title is the part's.
- No icon over the title (P2): the title (32 px, 700) comes straight after the breadcrumb, then
  the **facts**, one `p` of 14 px muted text under it (`Facts` in `learn/LessonFacts.tsx`, which the
  Lesson tab shows too). Both are of the page that is open (C5), which `pageOf` in `learn/path.ts`
  decides:
  - **The first part** (the overview), and a topic with no lesson: the topic's name, and "Core
    patterns · 8 min read · builds on Two Pointers · 2 of 5 solved" (no place out of the total, B13;
    the lesson's `minutes`, or "No lesson yet"; the topics it builds on as links; "No problems" for
    none; the count in the success text). A group or a topic before it that the topic has not is left
    out, not said, and so is a group that has the topic's own name.
  - **Any other part**: the part's `title`, and "Part 6 of 11 · 6 min read · 0 of 5 cards known":
    its place, its `minutes`, and in System design the `known` of `cards` of its part of the deck
    (`useDeck`, as Practice this part reads them). The cards are left out for a part with none, until
    the deck is read, and when it cannot be. An algorithms part never has them, and its deck is not
    read for this line.
- **Parts** (`Parts` in `learn/LessonParts.tsx`, a `nav` named "Parts"), when there are two or more
  (S14, P1): Overview, then each page by its `order`. One part is one link on a lesson's page (the one
  shown has `aria-current="page"`) and one button beside a problem (`aria-pressed`, `onPick`; the
  Lesson tab). A part read has a tick in the action colour (and ", read" for a screen reader). They
  have two forms, one component:
  - **Contents** (`form="contents"`), where the window is at least 1000 px wide (`useContentsBeside`,
    `matchMedia`; a browser without it, as the tests' jsdom, is narrow): a column `aside` beside the
    text, 192 px wide and 40 px right of it, `position: sticky` (24 px from the top of the page's
    box) so it stays in view while the page scrolls. `.mc-lesson-layout` is a grid of the 760 px
    text column and that column, centred together (`.mc-lesson-inner-beside` widens the page to
    hold both; the text column gives way first, `minmax(0, 760px)`). "In this lesson" (12 px, 600,
    muted), a line per part (14 px, secondary text) on a 1 px line at the left, a tick before the
    name, the open one in Ink, 600, with a 2 px action line over it, and under it "2 of 4 read"
    (12 px, muted). Pressing a part opens it.
  - **Folded** (`form="folded"`), in a narrower window and always in a problem's Lesson tab: under
    the facts, one button across the column (`.mc-lesson-folded-bar`, on the callout fill with a
    1 px `--mc-color-outline` line, radius 10 px) with "In this lesson" (13 px, 600, muted), the open
    part numbered and in 600 ("2. Networking", cut with an ellipsis when it is long), "1 of 11 read"
    (13 px, muted) at the right, and a chevron (down folded, up open). It has `aria-expanded` and
    `aria-controls` naming the list. The list under it (a `nav` named "Parts", or a `group` of
    `aria-pressed` buttons in the Lesson tab, `hidden` while folded) numbers every part, in two CSS
    columns, or one when its box is under 480 px (a container query on `.mc-lesson-folded`, not the
    window's width); the open one has the 2 px action line at the left, Ink, 600; a tick follows a
    part read. It is folded by default, is folded again on the part picked (it is open for one part
    only, so a part asked for from outside, as Stuck does, finds it folded too), and Escape folds
    it, with focus back on the button.
  A lesson of one part, or none, draws neither. The keys are the browser's: Tab reaches the button
  and then the parts in order, Enter or Space opens the list or a part. No lesson has a row of
  underlined tabs. Every colour is a `--mc-*` variable.
- **The page** (`LessonPart`): the part's Markdown (`GET /api/wiki/{slug}`), 15 px at a line of 1.7
  with 20 px headings, and the [visuals](#wiki-pages) where they stand. A paragraph that starts
  "**Key idea.**" is a callout with an amber lightbulb (`Markdown.tsx`, `.mc-key-idea`, on the
  callout colours), in every Markdown the app draws, and a quote that starts with a paragraph of
  "**More detail.**" alone is a closed `<details>` (`.mc-more`). The page's title, problems, backlinks and
  neighbours are not drawn: the lesson has its own. A `#section` in the address focuses and scrolls
  to that heading (`useSection`, the same as a page in the panel). A topic with no page says "This
  topic has no lesson to read yet."
- **Practice this part** (P5), on **every part** that has cards or a quiz, above the part's way
  on: the part's own rows, as the topic's below. The part's deck part, **Flashcards: Networking**
  with "5 cards · new" ("5 cards · 3 of 5 known" once some are known, "5 cards · 1 due" with some
  due), and a row per quiz whose every question links to the part (the quiz's `part`, worked out by
  the server): **Quiz: Networking** with "5 questions · not taken" or "5 questions · best 4 of 5".
  Each row is [its own link](#a-row-that-is-a-link) (`PracticeRow`), as those of the topic's are; it
  opens the part's session (`studyOfPart`, `?part=`) or the quiz, with `?from=wiki&page=<part>` as a
  problem has, so it leads back to this part. A part with no cards and no quiz has no such section.
- **Practice this topic** with "2 of 5 solved", **on the last part of an algorithms lesson only**: a
  row per problem of `problems` (a 16 px dot, the name, its difficulty as a pill), each to the
  problem with `?from=wiki&page=<part>`, so the problem leads back to this part. A pack may bring an
  algorithms topic a deck or quizzes (none does): they would be rows after its problems, each to its
  session or its screen (S9), as Cards & quizzes does not list them. A topic with no problem, no deck
  and no quiz has no such section; see [hidden topics](#hidden-topics) for those left out. A topic
  with no lesson has no parts, and its page is the last.
- **The whole topic** (`WholeTopic`, C11), **on the last part of a System design lesson only**, after
  Practice this part, with no count beside the heading: **Flashcards** with "50 cards · 15 due"
  (`deckMeta`; "50 cards" with none due; the topic is in the link's name, for a screen reader) and
  the dot its row has in [Cards & quizzes](#cards--quizzes), and **Quizzes** with "2 of 10 passed" and a dot that is not
  started with none passed, in progress with some and done with all (`quizzesStatus`). Both open
  `cardsAt(topic)`, `#/cards?topic=foundations`. The quizzes are `GET /api/quizzes?subject=&topic=`:
  a lesson shows without their row while they load, if they cannot be read, and when there is none.
- **The end** (`nav` "Lesson"), which the parts' order decides (`neighbours` in `learn/path.ts`):
  - A part that is not the last: **← <previous part>** at the left (none on the first, `rel="prev"`)
    and a primary **Next: <part> →** at the right (`rel="next"`), the part's own address
    (`partPath`). The screen is mounted afresh for each part, so it opens at its top.
  - The last part: **← <previous part>** at the left, and at the right **Read**, **Next topic:
    <topic> →** (`nextTopic`, the topic after it on the path, the lesson's own address; none for the
    last topic) and **Solve <first problem not solved>** (the one primary button; none when all are
    solved). A topic with a deck ends with a primary **Study 3 cards** (the due ones) or **Study
    cards** (none due, every card), to its session. **Read** marks the whole lesson, so it is offered
    here only.
- **Read** (`LessonRead.tsx`): read marks stay [the pages' own](core.md#lesson-read-marks), so it
  sends `PUT /api/wiki/{slug}/read` for each part not read yet, and the lesson is read when all are
  (M10). It is `aria-pressed`, with a tick once read and "Read on 16 December. Press to mark it
  unread." in its tooltip; pressed again, it sends `DELETE` for each. It then reads the path
  again, staying busy until that read settles (`useLoad`'s `refresh` settles with its load), so it shows only what the server
  answered and is never pressed on a state that is gone. A refusal is said beside it, and stays when
  the lesson's state changes all the same (one part unmarked, another refused); a part that was
  marked stays marked.
- **System design's lessons** (`#/sd/learn/<topic>/<part>`) are this screen too (`<Lesson
  subject="system-design" />`): every address it draws (parts, the way on, "builds on", links in the
  text, the redirects below) stays under `/sd/learn`; the breadcrumb is "System design / Caching",
  its first part a link to `#/sd/learn` (B3, C9: it names the subject, as Algorithms' does); the
  overview's facts say "6 of 14 cards known" in place of the problems solved, and a part's its own; and a topic with no problem has no
  Solve button, and its last part ends with [the whole topic](#a-lesson) above. A page of the other subject that a lesson links to opens
  through `#/wiki/<slug>`.
- **Links** go straight to the lesson that shows the page: the screen gives `WikiLink` the path's
  addresses (`WikiAddressProvider`), so `wiki:fixed-window#traps` is `#/learn/sliding-window/fixed-window#traps`.
- **Addresses that lead elsewhere** (`replace`, so Back does not bounce): an address whose part is the
  first one goes to the lesson's own; a part that is another lesson's goes to that lesson; a part that
  no lesson has goes to the lesson. An unknown topic is "No such topic".
- **`#/wiki/<slug>`** (`learn/redirects.tsx`) reads the path and goes to the lesson or part that shows
  the page, its `#section` kept; `#/wiki` goes to `#/learn`. A page that no lesson shows (a pack's
  page about a topic the path has not, or about none; the bundled packs have none) is drawn alone in a
  lesson's frame (`LoosePage.tsx`), its breadcrumb "Algorithms / <page>" ("System design / <page>" for a page of that subject, which `#/wiki/<slug>` does not find on Algorithms' path): the whole [page](#wiki-pages) with its
  problems, backlinks, read mark and neighbours. `#/roadmap/<id>?topic=<name>` goes to that topic's lesson.

## Wiki pages

What is left of the wiki's screen, used by [a lesson](#a-lesson), the [panel beside a
problem](#a-problem) and a page in no lesson, all in `screens/wiki/`.

- **A page as a whole** (`WikiArticle.tsx`, with `useWikiPage` for the request) is `GET
  /api/wiki/{slug}`: its [Markdown](#a-problem) with its `images`, the problems it walks through with
  their status (each opens a problem), the pages that link to it, and at the bottom the `previous` and
  `next` page of its topic (`Beside.tsx`), which in [the panel](#a-problem) stay in the panel. All of
  it comes with the page, so it needs no list beside it. `PageNotReady` and `useSection` are its
  loading and error states and its section scrolling, which a lesson's part shares.
- **Mark as read** (`ReadMark.tsx`). The end of a page as a whole (`.mc-wiki-end`) has a **Mark as
  read** button, then the `previous` and `next` page. Pressing
  it is `PUT /api/wiki/{slug}/read` and the button then says "Read on 16 December" (the year too when
  it is not this one), in the success colours; a second press is `DELETE` and it goes back. The
  button shows what the server answered, so it is never marked when the request failed: a refusal
  is said beside it, and it stays as it was. The mark is the page's own, not the problem's. It is
  [`read` and `read_at`](api.md) of every page, so the page needs no other request.
- **Visuals** (`visual/`). `Markdown` draws an image that is one of the page's
  [`visuals`](content.md#visuals) where it stands. `Visual.tsx` is the player (the picture, its
  caption, Play, Back, Next and a slider, and the code with the step's lines marked) or a still
  drawing; `Picture.tsx` draws every kind for both, and `visual.css` gives each mark its colour.
  - The pictures of a system are `SceneView.tsx` (its parts are in `Part.tsx`) and `Figures.tsx`,
    styled in `scene.css`: ink on paper with the primary colour picked in Settings, where the
    pictures of an algorithm have the accent.
  - **An animation without code plays once by itself** when it is in view. `stage.ts` gives the
    animations of a page their turns, so one moves at a time; starting another stops it, and one moved by hand
    does not start by itself again. With reduced motion none plays. A step first shows what travels
    (`onTheWay`, `journeys` in `sceneGeometry.ts`), and the next one comes once that has arrived and
    its caption can have been read (`readMs`).
  - One with code plays only when asked to. Play goes to the next step at once, then every 1.7 s (`STEP_MS`); any
    other button, the slider and the arrow keys stop it. Left and Right step it from anywhere in it,
    but on the slider, which has its own keys, and in code too wide for its box, which they scroll.
  - **A step is drawn from its own data alone**, so Back undoes Next from any step; a property test
    holds it to that, and another draws any data the validator lets through.
  - **Sizes follow the column, not the window**: the code is beside the picture from 700 px (a
    container query) and under it below that, and a picture is laid out in the pixels it has
    (`geometry.ts`), so its text stays readable in a 320 px page or a panel that scrolls by itself.
    Under the picture, the buttons come first and the code shows six lines, scrolled to those of the
    step, so the panel beside a problem shows the picture and what moves it together.
    The room of every caption and of every pile of calls is always kept, so the buttons do not move
    from step to step.
  - An array's window and pointers slide from step to step; with reduced motion they jump.
  - The caption is announced as it changes, and every step's caption is in a list for a screen
    reader; the picture itself is hidden from it.
  - A visual that cannot be drawn says why in its place, with an error boundary of its own.
- **Links** (`links.ts`, `WikiLink.tsx`). `wiki:<slug>` is `#/wiki/<slug>`, which leads to its
  lesson, or the lesson's address itself where the path is known; what is no slug is plain text. In a
  problem it opens [the panel](#a-problem); elsewhere it is a route. A modified click is
  the browser's, so the full page opens as it does anywhere. `wiki:<slug>#section` also scrolls to
  the heading and focuses it, in the page or in the panel, never the window. A section is the
  heading's text as GitHub names it: lowercase, without punctuation, a hyphen for each space ("When
  to reach for it?" is `when-to-reach-for-it`); a repeated heading gets `-1`, `-2`.

## A card session

`#/study/<subject>/<topic>` (`?all=1` for every card, `?part=<slug>` for one lesson part's, P5):
`screens/Study.tsx` (S7, S10; `docs/design/mvp.md`,
"System design"), full screen under [the problem's bar](#the-shell), in a column at most 640 px wide
whose box (`.mc-session`) scrolls only in a short window. The page is `.mc-main`'s `--mc-color-card`, as
on every other screen, so the card is a callout on it (C7). **The server decides every step**: the screen
starts a session (`POST /api/decks/{subject}/{topic}/sessions`, `every_card` for `?all=1`, `part` for
`?part=`), shows the
card its `next` names, sends each answer (`POST /api/card-sessions/{id}/answers`, `right: true|false`)
and draws the session it gets back, so which card comes next (a wrong one comes back before the end,
after the others) and when the session is `over` are never worked out here.

`#/study/<subject>` is **the subject's session** (S9): every due card of the subject (`POST
/api/card-sessions`), deck by deck in the path's order. The card says its topic with its part ("Caching · Invalidation"; the topic alone when the
part is the topic's own page or there is none), and its end has no **Study every card again**.

- **The card** (Callout fill and border, radius 10, padding 28 × 32): the lesson part it comes from
  (12 px, 600, Muted; the deck's name without one), the question (20 px, 600, Markdown) and **Show
  answer** (Space). Shown, the answer sits under a rule in the secondary colour, and two buttons
  fill the width below the card: **I got it wrong** ("again before you finish") and **I got it right**
  (primary; "back tomorrow", "back in 3 days" or "mastered" from the card's `if_right`), keys **1 and
  2**. The keys work only once the answer is shown, and the focus rests on the card, never on a button,
  so that a second Space cannot answer for the reader. A `wiki:` link in a card goes to its lesson.
- **The numbers**, each said once (C7): a 4 px bar in the action colour with "4 of 14" (the cards done,
  plus the one shown; `Progress`, whose text a screen reader hears when it changes), and in the
  problem's bar the score, "3 right so far" (the session's `right`), once a card has been answered,
  right or wrong. The wrong answers are counted on the summary.
- **The keys** are shown once, on the button each presses (the `Key` component, a `<kbd>` after the
  button's words, drawn in `currentColor` so that it is readable on the primary button in both
  themes): **Show answer** `Space`, **I got it wrong** `1` and **I got it right** `2` (on the name's
  line, not on the one under it). No hint line is kept under the card, so nothing moves when the
  answer shows. Each button that has a key carries `aria-keyshortcuts` (`Space`, `1`, `2`) and its
  `<kbd>` is `aria-hidden`, so a screen reader reads the name once and the shortcut from the attribute.
- **The end** (`over`): "Session complete", the cards right, the wrong answers given, when the next card
  is due ("Tomorrow"), then **Back to <where it came from>** (primary) and **Study every card again**,
  which studies the same part again for a part's session.
- **A reload carries on**: the session's id is kept for the tab under the history entry's key
  (`sessionStorage`), so a reload, or Back from a lesson, reads the same session
  (`GET /api/card-sessions/{id}`) instead of starting another; one that cannot be read starts afresh.
  A screen drawn twice (a dev build does) starts one.
- **No card due** (`422 nothing_due`) is not a fault: "No card is due here" with **Study every card**.
  Another failure is an error with Try again.

## A quiz

`#/quiz/<slug>`: `screens/Quiz.tsx` (S8, S10), the same frame. It reads the quiz without its answers
(`GET /api/quizzes/{slug}`) and the subject's path, for the links.

- **A question** (the same card, named "Question 3" for a screen reader only): the question (20 px, 600)
  and its choices as rows
  (radius 8) with a lettered circle, real radio buttons that only look so (arrow keys move between
  them). Keys **A to D** pick, **Enter** (or **Check**) checks it: `POST /api/quizzes/{slug}/check`
  marks the right choice in Action and a wrong pick in Hard, and shows **Right.** or **Not quite.**,
  why, and "Reread <part>", a link to the lesson part the question names (`wiki` slug and optional
  `#section`, resolved with the path, `partLink`). Enter again, or **Next question** (**See the
  score** on the last), goes on. **A key is shown once, on the button it presses** (the `Key`
  component, a `<kbd>` after the button's words): **Check**, **Next question** and **See the score**
  show `Enter`, the choices show their letters, and no line of hints is kept under the card.
- **The numbers**: "3 of 10" by the progress line, and "2 right so far" in the bar from the first check
  (C7). At the end the bar says "Finished · 8 of 10 right".
- **The last answer** scores the attempt (`POST /api/quizzes/{slug}/attempts`, the choices in order):
  "Passed" or "Not passed yet", the score, the best score (the server's, which keeps the best), what
  it takes to pass (80 %: "8 of 10"), "A new best score." when it beat an earlier one, what was missed
  with the right choice and its lesson link, and **Try again** (primary when not passed) and **Back to
  <where it came from>**.
- **A quiz left half-way** (the link to a lesson part) is kept in memory (`session/keptQuiz.ts`), so
  Back from the lesson finds the same question, checked. Nothing of a quiz is kept by the server
  before its last answer.

The mock API answers both (`api/mockCards.ts` with its sample cards in `mockDecks.ts`, and
`mockQuizzes.ts`) by the server's rules, so `npm run dev:mock` shows them at
`#/study/system-design/caching?all=1` and `#/quiz/choosing-a-cache`.

## Topic icons

`topics/TopicIcon.tsx` holds one drawing for each topic of the bundled learning path, keyed by
the topic's name, which is the name the pack writes: a drawing is never found by a slug, an
abbreviation or a hue. Any other topic, such as a user's pack may have, or System design's, has no
drawing and `TopicIcon` renders `null` for it: there is no stand-in, since the only candidate
looked like the app's logo. A caller that wraps the icon in a box (Today's tile) leaves the box
out when `hasTopicIcon(name)` is false. The drawings are the approved sheet's, copied as they are:
a 24 × 24 viewBox, stroked at 1.8, with the rest of the drawing in the text's colour
(`currentColor`) and the part the sheet gives the accent in the accent. Copying one, changing one,
or adding a topic:

- Put the shape elements (`path`, `rect`, `circle`) in the `DRAWINGS` map under the exact topic
  name, inside the 24 × 24 viewBox, and do not rescale a drawing to fit: `size` scales every one
  alike.
- Leave the rest unclassed. Give the part the sheet fills with the accent `mc-topic-icon-fill`,
  and the part it strokes with it `mc-topic-icon-line`; `topics/TopicIcon.css` is the only place
  those two say which of the theme's variables they use.
- Every drawing must be its own; two topics that share one fail the test.
  `scripts/topic-icons.test.mjs` reads the bundled path's `packs/neetcode-150/roadmaps/neetcode.toml`
  and fails until each of its topics has a drawing, so adding a topic to the path names the
  drawing that is still missing. It never copies a list of names.
- The 18 names are in `TOPIC_ICON_NAMES`, and `hasTopicIcon(name)` is what a screen may ask.

The icon is decoration, always with the name and never instead of it: every one is `aria-hidden`
with no label, so a heading, a pill, a row or a link keeps the accessible name it had. It is
15 px beside a name in the problem page's pills, and 20 px in the 36 px tile of Today's Pick up
and Start here. A lesson's page has none over its title.

## Settings

A page, `#/settings` (`screens/Settings.tsx`), in `.mc-page` like Review: the title **Settings**, then
sections one under another, no menu. It reads `GET /api/machine` and `GET /api/health` each time it
opens, each on its own, so that one failing leaves the rest; the theme and the text sizes are
already in use by then. There is no setting for how many runs go at once or how much memory they
take: the server picks both ([core.md](core.md#limits)). Changes apply and are saved at once, so
there is no Save or Cancel. The old dialog is gone: a link to a part of Settings is an address,
`settingsAt(part)` (`/settings?section=<part>`, built by `shell/SettingsLink.tsx`), which opens
Advanced and scrolls to that part, whose heading takes the focus; `section=blind` is the Hide topics
switch in Appearance instead (Problems' "Topics are hidden" leads to it), which takes the focus.

- **Appearance** (`settings/Appearance.tsx`). The theme as a segmented control, **System | Paper |
  Paper dark** (System follows the computer), in the quick panel's order and words (`themeLabel`,
  which the panel uses too; B7); under it **Primary colour** ([the themes](#themes)): five 30 px
  round swatches 10 px apart, **Green** (the default), **Blue**, **Purple**, **Rose** and
  **Graphite**, drawn in the shades of the theme on screen. The note names the chosen one ("Buttons,
  progress and the open tab. Blue is chosen."). The chosen swatch has a 2 px outline of
  `--mc-color-ink`, 2 px out, and a check mark in its text colour; each has a 1 px inset line in
  `--mc-color-paper`, so that a light one shows on Paper dark. It is a `radiogroup` labelled by its title, each swatch a
  radio named by its colour; the arrows, Home and End move the choice and the focus together, and
  only the chosen swatch is in the tab order. Then **Editor font size**, 12, 13, 14 or 16 px; and
  **Hide topics until solved** ([what it does](#hidden-topics)), a switch that can be pressed once
  the setting is read (B11). Each applies at once and is saved with `PATCH /api/settings`; if the
  server refuses, the previous value comes back with the refusal (`useThemePick`, `usePrimaryPick`
  and `useBlindSwitch`, `settings/hooks.ts`, which the quick panel uses too).
- **Your progress** (`settings/Progress.tsx`, with `settings/backup.ts`). Three rows. **Export…**
  saves everything to a file: in a browser the answer of `GET /api/backup` is downloaded under its
  `Content-Disposition` name (`morecode-backup-<date>.db`); in the desktop app `data.saveBackup()`
  opens the system's save dialog ([updates.md](updates.md#the-bridge)), and a cancelled dialog says
  nothing. **Import…** picks a file (`Backup file to import`, over 512 MiB it is refused before
  it is sent), asks "Replace your progress with this file?", then `POST /api/restore` with the file
  as the body. **Reset progress** asks for the word RESET to be typed, then `POST /api/reset`.
  Both questions are modal dialogs (`settings/Confirm.tsx`: Escape and Cancel close them, a press
  outside does not). The server takes a backup of what was there before either, and the page names
  its file and says Import takes it back. A 409 `runs_active` leaves the question open with "Try
  again", as there is no route to stop runs from here; `not_a_backup`, `backup_too_new` and
  `too_large` say what is wrong with the file. Under the rows, "Your data is in <folder>" (the
  machine's `data_dir`, "inside the container" in Docker). What follows a change is
  [below](#changing-all-the-data).
- **Updates** (`settings/Updates.tsx`), only with the [desktop bridge](desktop.md#the-bridge)
  (`useDesktop()`); in a browser, Docker or `dev:mock` there is no section. [updates.md](updates.md#the-bridge)
  describes its rows: the switch, the channel, the version and **Check now**. It subscribes to
  `onState` while it is shown.
- **Advanced** (`settings/Advanced.tsx`), a fold, closed unless a link names a part. It reads
  `GET /api/settings` and `GET /api/agents` only when it opens, and holds:
  - **Where you start** (`settings/Practice.tsx`): **Open where you left off** ([what it does](#where-you-left-off)),
    "After a restart, Problems opens where you left it: its filters and scroll, and the problem you
    had open." It changes at once and goes back, with the reason, if the server does not save it
    (`useRememberPlaceSwitch`, `settings/hooks.ts`).
  - **Timer** (`settings/Timer.tsx`): **Start the timer when I type**, "The first change to the code
    starts it. The play button still starts it, and a timer you paused stays paused." It
    [starts the timer](#the-timer-starts-on-the-first-change-to-the-code) from the first change to the
    code, is on until set, and goes back with the reason if the server does not save it
    (`useTimerOnTypingSwitch`, `settings/hooks.ts`).
  - **Text size** (`settings/TextSize.tsx`): the app's text as five buttons, the code as a slider and
    the status line's − and +, a preview, and **Back to the default sizes** ([Text sizes](#text-sizes)).
  - **Agents (MCP)** (`settings/Agents.tsx`): how to add MoreCode's MCP server to an agent, from
    `GET /api/agents` ([cli-mcp.md](cli-mcp.md#adding-it-to-an-agent)): a tab each for Claude Code,
    OpenCode and Other (the arrow keys move between them), each step under what it is for, with
    **Copy**. Copy writes the text to the clipboard and says Copied; where the clipboard refuses, it
    selects the text and says to press Ctrl+C. When the server runs from an AppImage (`link`), the
    two commands that link it as `morecode` come first, copied together. Then the
    [last use by an agent](cli-mcp.md#the-last-use-by-an-agent). It adds nothing to an agent and
    makes no link: both are copied and run by hand.
  - **This machine** (`settings/MachineSection.tsx`): cores, memory and the scheduler's load as three
    tiles, each saying when a cgroup limits it; the sandbox level as a badge (Full, Container or
    Degraded) with a line on what it means, its layers, and `report` under "Full report".
- **About** (`settings/About.tsx`): the version the server runs, from `GET /api/health`.

The page is not modal, so the app's shortcuts work on it, unless a question (a `<dialog>` opened
with `showModal()`) is open: then the focus stays inside it, nothing behind can be pressed, and
every shortcut attached with `listenKeys` (`shell/shortcuts.ts`) is quiet. **A new one uses it
too.** The [text size](#text-sizes) keys go on working. Its styles are in `screens/Settings.css`, with
`--mc-*` variables only; the segmented control's track is `paper100`, so on Paper dark it is darker
than the page's card, as the sidebar's is.

### Changing all the data

Import and Reset replace what the server holds, and the UI keeps some of it itself.
`shell/dataChange.tsx` (`useDataChange`) does the whole thing around the request:

1. The drafts stop sending first (`holdDrafts`): a save on its way could land after the change and
   write the old code back. If the request fails they are released and go on.
2. After it succeeds, the drafts and their `localStorage` copies are dropped (`discardDrafts`), the
   solve timer is forgotten, the [kept places](#where-you-left-off) are dropped (`dropPlaces`), and
   the workspace's caches are cleared: the problem as it was left (`forgetPlace`: its tab, hints
   and cursor), the runs and the custom cases.
3. The theme, the text sizes, the settings for where you left off, for the timer and for what is
   open in Learn and in Cards & quizzes are read again from `GET /api/settings` (an import can bring others in, so `setChoice` and `setSizes`, not `adopt`).
4. The data version goes up (`DataVersionProvider`, `useDataVersion`): the Settings content and the
   sidebar are keyed on it, so they read again and the page keeps only what it said about the change.
   Every other screen reads its data when it opens.

### The quick panel

What the **Settings** button of a problem's bar opens (`shell/QuickSettings.tsx`, through
`shell/SettingsButton.tsx`): a small panel kept inside the window, under the button, right-aligned,
with what is changed most often. Its button says whether it is open (`aria-expanded`). The sidebar's
Settings does not open it: it goes to the [page](#settings).

- **What it holds.** The theme, as a chip for each choice with a round swatch of its colours; the
  app's text, a step smaller or larger (90% to 150%); **Hide topics until solved**, which can be pressed once the setting is
  read; and **All settings**, which closes it and goes to the [page](#settings). Each change applies at once and is saved, as on the page, with
  the same hooks, and a refusal shows in the panel.
- **Opening and closing.** The focus goes to the theme in use. Escape (caught on the window while
  the panel is open, so it closes it wherever the focus is and nothing behind it gets the key; a
  control disabled under the focus leaves it on the body), Tab past either end, a press anywhere
  else, the button again, and a resize close it. Escape and Tab give the focus back to the button.
- **Not modal.** It is a `role="dialog"` popover, not a `<dialog>`: the screen behind it can still
  be used, and the [problem list's keys](#problems) leave it be, as they do every popover.

## Text sizes

Two settings that never change each other: `code_size_px`, the text of the editor and of nothing
else (10 to 28, 13 by default), and `app_text_percent`, all other text, code samples and results
included (90, 100, 110, 125 or 150). `theme/sizes.ts` has the values; the server refuses any other.

- **Shortcuts** (`shell/TextSize.tsx`). Ctrl/Cmd with +, − or 0, and Ctrl/Cmd with the wheel, which
  is also what a pinch on a touchpad sends, change **what the pointer is over**: the code over the
  editor and its status line (`data-zoom="code"`), the app's text anywhere else. With the pointer
  out of the window the focus decides. The new size shows for a moment over what changed. They are
  caught on the window, so the browser's own zoom, which would enlarge both, is not reached; the
  desktop window has none ([desktop.md](desktop.md#the-window)). They work on the
  [Settings page](#settings) too.
- **Saving** (`shell/sizeSaver.ts`). One `PATCH /api/settings` 300 ms after the last change, and at
  once as the page closes. What the server does not take stays on screen and is sent again with the
  next change; Settings says why. As with the theme, a copy in `localStorage` spares the next start
  a jump, and the settings win over it.
- **The app's text** is the theme's, scaled: `withTextSize` multiplies `ui.text`, `ui.leading`,
  `ui.control` and `ui.row`, so `useTheme().theme` and the `--mc-*` variables agree (the problem list
  takes the least height of its rows from it). Spaces stay, so that more fits. A length written in a stylesheet
  that has to grow with the text (an icon, a column of a table) is
  `calc(15px * var(--mc-text-scale))`. The wiki's pictures are laid out in their own
  pixels and enlarged with `zoom`; a `--mc-ui-text-*` inside them is divided by the scale, as it has
  grown already.
- **The code** is `--ws-code`, set on the editor's element by `CodeEditor.tsx`.

## Themes

The folders in the repository's `themes/` are bundled at build time. `paper` and `paper-dark` are in
AnyDag's format; since #390 they hold the redesign's colours (M1), with two keys AnyDag's own do not
have: `color.action` (`fill`, `hover`, `text`) and `color.callout` (`fill`, `border`), so
`--mc-color-action-fill` and `--mc-color-callout-border`; and `color.step` (`current`, `future`)
for the [review step](#shared-parts)'s bars, which Paper keeps at the design's pale pair and Paper
dark draws apart (the current bar and the future one were 2.08:1; now 5.6:1, with the done bar 3.3:1
from the future one and the current bar over 8:1 on every surface); and `color.difficulty.medium`,
the Medium pill's fill everywhere it is drawn (Problems, Today, Review, Learn, the jump box and the
workspace's bar), the design's `#F7ECDC` in Paper and `#3B2F24` in Paper dark, where the In progress pill keeps
`warningSoft` (#402; a test holds that the two fills differ in every theme). Every theme defines the four (a test holds it), and `ui/scripts/themes.test.mjs` holds their contrast: the action's text on its fill and hover,
the fill against the card, the chrome and the callout, and the text colours on each. `theme/vars.ts` flattens one onto `<html>` the way AnyDag does, as
`--mc-*`: `color.successSoft` is `--mc-color-successSoft`, `ui.space.2` is `--mc-ui-space-2`, and
the theme's own `var(--dag-…)` references are renamed. Components use only these variables.

The choice is `system` (Paper or Paper dark, as the desktop is) or a theme's name. The shell takes it
from `GET /api/settings`; a copy in `localStorage` avoids a flash on the next start. `useTheme()`
gives `choice`, `theme` and `setChoice`, which changes the screen only: saving the setting is the
caller's job.

**The primary colour** (P7). Each theme has `color.primaries`, a map of `green`, `blue`, `purple`,
`rose` and `graphite` to a `{ fill, hover, text }` like `color.action`, in a shade for that theme
(Paper's and Paper dark's). `color.action` stays the default, the green. The
choice is the `primary` setting (`green` by default; the server refuses any other word with
`invalid_primary`, and `morecode config set primary blue` and the MCP tool `update_settings` set it
too). `themeVars(theme, primary)` (`theme/vars.ts`) does not turn the map into variables of its own:
it sets `--mc-color-action-fill`, `-hover` and `-text` from the entry named `primary`, and from
`color.action` when the theme has none of that name or has no `primaries` at all, so a theme added
later may leave them out. `useTheme()` also gives `primary`, `setPrimary` and `adoptPrimary` (as
`setChoice` and `adopt`, so a slow settings answer cannot undo a pick), and `theme/primary.ts` has
the five names, their labels and the `localStorage` copy (`morecode.primary`) that spares the first
paint a flash. What follows the choice is whatever uses `--mc-color-action-*`: the main buttons, the
progress bars, the open tab's underline, the done dots and the read ticks. What does not: the
success colours (`success`, `successSoft`, `successText`, `successBorder`: "solved", "2 of 6
solved", right answers counted), which stay green because they say *correct*, and the accent (links
and topic pills). `ui/scripts/themes.test.mjs` holds every primary of every theme to 4.5:1 for its
text on its fill and on its hover, and 3:1 for its fill on the page.

`scripts/check-colours.mjs`, part of `npm run lint`, rejects hex colours, colour functions and named
colours in `src/`. A test rejects a `--mc-*` variable that some theme does not define.

## API client

`createApi()` gives `client` (openapi-fetch, typed by `schema.d.ts`) and `events(path, onEvent,
signal, method)`, `method` being `GET` unless the route is posted; components get it from `useApi()`. `unwrap` turns a `{ code, message }` refusal into an
`ApiError`. The UI holds no token: the server's cookie or Electron's protocol adds it.

`events` reads server-sent events through `fetch` rather than `EventSource`, so the mock server can
serve them and they work on a custom scheme. It does not reconnect: it resolves when the server
closes the stream or the signal aborts, and rejects when the stream breaks.

`npm run gen:api` regenerates `schema.d.ts` from `docs/api/openapi.json`; the file is committed and a
test fails when it is stale. `openapi-typescript` needs the TypeScript 5 compiler API, which
TypeScript 7 does not have, so `codegen/` pins its own TypeScript 5 and lockfile.

`docs/api/openapi.json` is generated by the server ([`api.md`](api.md#one-declaration)).
`src/api/mock.ts` is a `fetch` that answers the routes the screens use (including `GET /api/backup`,
`POST /api/restore` and `POST /api/reset`, which keep a copy of its data in memory, so that Export, Import
and Reset work in `dev:mock`): tests pass
`createMockApi().fetch` to `createApi`, and `npm run dev:mock` runs the app against it
(`src/api/mockReviews.ts` has the review queue and the code that was never run, with its days
counted from a fixed `TODAY` in tests and from today in the dev server, where the first problem
to review has a draft left half done, which starting it keeps under Not run; `sandbox(level)` builds the machine's sandbox for a test, or for
`?sandbox=` in the URL). It has one bundled set, a Blind 75 of its three problems. It hides topics
by the server's rule, and an accepted Submit solves its problem. A build leaves it out.

## Tests

`npm run test` runs two groups, one after the other (`vite.config.ts`): every test file in parallel,
then the `*.timing.test.tsx` files, one at a time. A test that holds a time budget measures the wall
clock, so it goes in such a file: no other test file runs beside it.

A test that holds a time budget follows the judge's rule (`crates/morecode-judge/tests/load/mod.rs`),
in `src/test/budget.ts`: the strict bound when at least one CPU was idle on average while it was
measured (`/proc/stat`), and always under `MORECODE_REQUIRE_TIME_BUDGETS`, which CI sets; a looser one,
still far below what a regression takes, only when none was. It passes if one of three tries is in
budget. `Problems.timing.test.tsx` has a keystroke at 16 ms when a CPU is free and 40 ms when none is
(an i5-8300H with two busy processes per CPU took 20 ms, and a keystroke that draws every row takes
hundreds). The timing group has the same 30 s limit as the others, since a busy machine can take
longer than Vitest's default 5 s to run one.

`waitFor` and `findBy…` wait up to 20 s (`src/test/setup.ts`), as a busy machine can take seconds to
draw a screen. A passing test is no slower for it, so give a wait no shorter limit of its own.
