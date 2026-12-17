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
| `src/shell/` | The top bar and its [update button](#the-update-button), the [settings dialog](#settings), the [sandbox notice](#the-sandbox-notice), the error boundary, the loading, empty and error states, `useLoad`, and the [desktop bridge](desktop.md#the-bridge) (`desktop.ts`, a copy of the shell's file; `useDesktop()` is `null` without it), and the [text sizes](#text-sizes) |
| `src/screens/` | One file per screen, with a folder beside it for a screen's parts |
| `src/topics/` | A topic's [drawing](#topic-icons), by name, and the open frame any other topic gets |
| `src/api/` | The client, the SSE reader, the mock server, the generated `schema.d.ts` |
| `src/theme/` | The theme loader and `ThemeProvider` |
| `codegen/` | The type generator, a package of its own |
| `scripts/` | The colour check, and tests that read files from outside `src/` |

## Shell and screens

The routes are in the URL hash (`#/home`, `#/practice`, `#/practice/<slug>`, `#/progress`,
`#/wiki/<slug>`), so one build works from `morecode serve` and from Electron's `morecode://` without
the server knowing any of them, and asset paths are relative. A problem is opened under Practice,
which is lit on it. The addresses of earlier versions (`#/problems`, `#/problems/<slug>`,
`#/roadmap/<id>` and `#/workspace/<slug>`) are [redirected](#practice) to it.

The top bar has a tab for each screen (Home, Practice, Wiki, Progress), and at its right end
**Settings**, then the [update button](#the-update-button). Settings is not a screen: its button
opens the [quick panel](#the-quick-panel), whose **All settings** opens a [dialog](#settings) over
the screen you are on. At 900 px and below the button is the sliders icon alone, with its name kept
for a screen reader, and the gaps are smaller.

A screen is a component in `src/screens/` with an entry in `src/routes.tsx`. It renders inside the
shell, under an error boundary that clears on navigation and a `Suspense` boundary for lazy screens.
`useLoad(load)` runs a request with `load` wrapped in `useCallback`, and `shell/states.tsx` shows
what it returns (`Loading`, `ErrorState`, `EmptyState`). Its `refresh` asks again behind what is shown,
and keeps that if the request fails; `reload` shows the loading state.

### What may scroll

**The document never scrolls.** The app is as high as the window, the top bar stays in view, and what
does not fit scrolls in a box under it, or in the [settings dialog](#settings) over it:

| Screen | What scrolls |
|---|---|
| An empty or error state | `.mc-main`, the box around every screen |
| The settings dialog | its menu (`.mc-settings-menu`) and the section beside it (`.mc-settings-pane`) |
| Home | the screen (`.mc-home`) |
| Practice, the List | the table (`.mc-table-view`) |
| Practice, the Roadmap | the graph (`.mc-graph-view`) and the topic's panel (`.mc-topic`) |
| Progress | the screen (`.mc-progress`) |
| Wiki | the list (`.mc-wiki-index`) and the page (`.mc-wiki-page`) |
| A problem | its tab (`.mc-ws-panel`), the wiki's page (`.mc-ws-wiki-body`), the editor, the console (`.mc-console-body`) |
| The Roadmap view, the Wiki and a problem in one column (760 px) | `.mc-main`; the graph sideways, and the wiki beside a problem still by itself |

Small parts scroll in place too: a wide block of code, a picture, a visual's code, a case's value and the completion list.

**A box that scrolls and holds more than plain text is `position: relative`.** Text for screen readers
only (`.mc-sr-only`) is `position: absolute`, and a box that is not positioned neither clips nor
scrolls it: it is placed against the document, as deep as it is in the box, and the document grows past
the window to hold it. The window then has a scroll of its own, which takes the top bar out of view,
leaves the space under the app empty, and stays when the window is enlarged
([#306](https://github.com/anydagorg/morecode/issues/306)). Do not hide that with `overflow: hidden` on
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
- It adds nothing to the screen: there is no Back button. What the tabs remember is [Practice's
  place](#practice).

## The update button

`shell/UpdateButton.tsx`, the last item of the top bar, at its right end after Settings. It shows what the
[bridge](desktop.md#the-bridge) says: `state()` once, then each `onState`. What each state looks like
is in [updates.md](updates.md#the-ui). Without a bridge it renders nothing, and so do `unsupported`,
`disabled`, `idle` and `checking`.

- The download starts by itself, so in `available` and `downloading` the button does nothing. It is
  `aria-disabled`, not `disabled`, so the keyboard can still reach its name.
- A refused restart (`busy`, `cancelled`, `failed`) is said beside the button for 5 s. The text is
  kept apart from the state, so it survives `ready` → `installing` → `ready`, whichever of the answer
  and the change arrives first.
- An error says its short message, with the whole of it in the tooltip, and **Retry**. When the shell
  gives a release page, a **Release page** link opens outside the app; it sits outside the note whose
  message is cut, so it stays visible and clickable, and the keyboard reaches it.
- It takes only the width the navigation leaves: a long error is cut, with the whole of it in the
  tooltip. At 900 px and below, which covers the app's smallest width (800 px), it is an icon only,
  its text hidden from the eye but not from a screen reader, and a refused restart is said under it.

## The sandbox notice

`shell/SandboxNotice.tsx`. When the sandbox is `degraded` ([D6](../plan.md): only the
resource limits hold), a warning says what a run can reach (the files this user can read, other
programs' environments, local sockets) and links to Settings, whose "Full report" is the report. It
appears in two places:

- on the [Practice](#practice) screen, above the filters;
- on [a problem](#a-problem), under the header with Run and Submit, above the editor.

`Shell` wraps the screens in `SandboxNoticeProvider`, which asks `GET /api/machine` once and keeps
the level, so a screen does not ask again. The notice is a named region (`Sandbox warning`) with its
words and an icon, so it does not rely on colour, and its colours are the theme's `warning*`
variables.

- **Once per session.** The close button dismisses it everywhere: the provider remembers it for as
  long as the page lives, so it stays away on the other screen too, and a reload shows it again.
- **Only when degraded.** `full` and `container` show nothing, and so does a failed or missing
  answer: the level is then not known, and a notice that may be false is worse than none.
- `npm run dev:mock` shows it with `?sandbox=degraded` before the `#`
  (`http://localhost:5173/?sandbox=degraded#/practice`); `?sandbox=container` shows the other level.

## Home

`#/home`, which is where the app opens: `screens/Home.tsx` with its parts in `screens/home/`. `#/` is
[`StartPlace`](#where-you-left-off), which goes there. It reads `GET /api/activity?weeks=16` and
`GET /api/today`, each on its own: if the activity fails, the card still shows, and the other way
round. Both are read each time the screen is opened, as no event announces a change. The server
sends every number; the screen only lays them out.

- **The heading** is today's date as the app writes dates elsewhere ("Tuesday 15 December", in
  `en-GB`), with "Good morning", "Good afternoon" or "Good evening" by the hour. It is a paragraph:
  the screen's heading is "Home", for a screen reader only, as the other screens have theirs.
- **The strip** (`HeatMap.tsx`, `Streak.tsx`): "Your last 16 weeks, every area" as a heat map, with a
  Less to More key, then the streak, then "A day counts when you solve a problem, do a review or read
  a lesson, in any area." There is no daily goal. The map has a column for each week, Monday at the
  top; `calendar.ts` lines the 112 `days` up from each `date` (the same layout as the CLI's
  `render.rs`, `activity`), so the first column starts with what its first day left of the week and
  the last ends where today does (17 columns unless today is a Sunday). A day is as dark as its total
  (solved, reviewed and read): none, 1, 2, 3 to 4, and 5 or more, which is the CLI's key too. It is
  one picture for a screen reader (`role="img"`, with the three sums); each square says its day to a
  pointer. The streak reads "9 days", "streak, your longest yet. One more today keeps it." (or "Done
  for today."); with none it says "No streak yet" on a first start, with nothing in any day, and "No
  streak now" after one that ended, with the longest.
- **The card** (`AreaCard.tsx`), one for each area of `GET /api/today` (one, Algorithms, until
  subjects ship): its name, "64 of 152 solved" with a bar, "7 this week", then **Today, in order**
  with its steps numbered, then the links Practice, Learn and See progress. Practice leads to
  [Practice](#practice) (the List) and Learn to the Wiki until its own screen exists. With no step it says so. A step is a row
  with a button, and the button's name says what it opens:

  | Step | Says | Button |
  |---|---|---|
  | Review | "Review 2 problems", their titles in the server's order (cut, with the whole list in the tooltip) and "~10 min" when the server has an estimate | **Start**, which opens the first, `#/practice/<slug>?from=review`, as the list's review card did |
  | Continue | "Continue <title>", its difficulty, main topic and "your draft from Sunday is kept" (a draft's day, "today" or "yesterday"; left out when it has none), "~40 min" | **Open**, the problem |
  | Next topic | "Next on the roadmap: Stack" ("Start the roadmap: …" before the first solve), "0 of 7 · read Monotonic stack first, in Learn" | **Read**, the topic's first lesson in the Wiki; with no lesson **Open**, the topic on [Practice's Roadmap](#practice) (`#/practice?view=roadmap&roadmap=<id>&topic=<name>`) |

  The topic is left out of Continue while the problem's topics are [hidden](#hidden-topics).
- **This week** (`ThisWeek.tsx`), beside the card, from the last days of the same `days`: what was
  solved since Monday, the practice days (days with anything done), and a bar for each day, Monday to
  Sunday, as high as its total against the week's best. Then a dashed **More areas** note.
- **The review card has left the problem list.** Its place is the Review step. The list keeps the To
  review set in its set menu ([Reviews](#reviews)). A problem opened from the step has "Home · review"
  as its way back, which leads to Home.
- **States.** Loading says so in the strip and in the card's place; an error says so in its place
  with **Try again**. A first start has the strip empty (every square the lightest, "No streak yet")
  and the roadmap's first topic as the one step.
- **Small windows.** The card and This week stack below 760 px. `.mc-home` scrolls by itself.

`screens/Home.test.tsx` and `screens/home/calendar.test.ts` hold each step, the first start, the
strip and the states. `npm run dev:mock` shows it with the mock's `GET /api/today` and
`GET /api/activity` (`api/mockHome.ts`), counted from its own problems, drafts, reviews and lessons.

## Practice

One tab, **Practice**, with two views of the same problems, a **List | Roadmap** switch at the end of
the filter row: `screens/Practice.tsx`, with the List's parts in `screens/problems/`, the Roadmap's
in `screens/roadmap/` and what they share in `screens/practice/`. The Roadmap used to be a tab of its
own, and a problem opened from it moved you to another tab ([#382](https://github.com/anydagorg/morecode/issues/382)).
`GET /api/problems` is asked once, with no filter (and `GET /api/sets` for the [set menu](#problem-sets)),
and the List filters in the page, so a keystroke needs no request. `problems/filters.ts` repeats the
[server's search](catalog.md#search) rules, text included: change them together.

- **Addresses** (`practice/address.ts`, the one place that writes and reads them):

  | Address | Is |
  |---|---|
  | `#/practice?set=blind-75&view=roadmap&roadmap=<id>&text=sum&difficulty=easy&difficulty=hard&topic=Trees&status=todo&starred=true` | the screen: the set first, then the view and the roadmap, then the List's filters, named like the route's parameters |
  | `view` | `roadmap`, or left out for the **List**; `list` is read as the List |
  | `roadmap` | the roadmap's id, left out for the first roadmap |
  | `topic` | one topic, for both views: what the Roadmap selects, and what the List goes to (below) |
  | `#/practice/<slug>?set=…` or `?from=…` | a problem, with its [set or origin](#a-problem) |

  Filters are written with `replace`, so typing adds no history entry and Back from a problem restores
  them, and a change of filters leaves the view and the roadmap as they are. The switch is a step in
  the history: Back returns to the view before.
- **Old addresses** (`practice/redirects.tsx`) are redirected with `replace`, so Back does not bounce
  through them, and keep their query: `#/problems?…` goes to `#/practice?…`, `#/problems/<slug>?…`
  and `#/workspace/<slug>?…` to `#/practice/<slug>?…` (`#/workspace` to the screen), and
  `#/roadmap/<id>?topic=<name>` to `#/practice?view=roadmap&roadmap=<id>&topic=<name>` (`roadmap` only
  when the address had an id).
- **The switch** (`practice/ViewSwitch.tsx`) is two links, the open one marked `aria-current`, to the
  same address in the other view: the set, the search, the filters, the topic and the roadmap come
  along. **The topic is shared.** On the Roadmap it is the selected node; switching to the List goes
  to it: in a set that has a section for it (Blind 75 has one for each roadmap topic), the List scrolls
  to that section and marks it (`aria-current`), and the other sections stay; with no such section (all
  problems, a list of yours) the topic is the Topic filter, as it always was. The topic panel's
  **Show in the list** is the same link. While [topics are hidden](#hidden-topics) the List has no
  topic, and the panel has no such link.
- **The first view** is the List: a new data directory has no place, and `#/practice` is the List with
  no filters. After that the tab returns to the place, the view included.
- **The Roadmap view** shares the filter row and counts within it: the chosen set goes to the route
  (`GET /api/roadmaps/{id}?set=`, empty is All problems), so the graph's counts and bars and the
  panel are the set's ([Roadmap](#roadmap)). The search and the filters (difficulty, starred, status;
  the topic is the selected node) are the List's and kept for it. A topic that the set has nothing of,
  or that they leave empty, is dimmed.
- **The Practice tab** in the top bar is lit on `#/practice` and on any problem, whatever opened it
  (the List, the Roadmap, a wiki page, Progress, Home, a review). Pressed on Practice it goes **one
  level up**, as a phone's tab bar does, and never forgets the problem on the way
  (`shell/practiceTab.ts`, with the rule in `practice/up.ts` as plain functions):

  | You are on | It leads to |
  |---|---|
  | a problem | the place it was opened from (the view, the set and the topic), with the problem marked **Open**. A problem opened from elsewhere (a wiki page, Progress, Home, a review) goes to Practice's place, at the problem's topic when the set holds it, else at its topic in All problems |
  | the List or the Roadmap, with a topic selected | the whole set, with no topic |
  | the List or the Roadmap, with no topic but a search or filters | the search and filters cleared; the set, the view and the roadmap stay |
  | the bare set | nothing: it stays |
  | another screen (Wiki, Progress, Home) | where you last were under Practice, exactly: the open problem, or, once you have gone up from it, the place |

  A problem opened from the List (`?set=…`) or from a roadmap topic (`?from=roadmap&…`) goes up to
  the place as it was left when that is its own (the same set, or the same roadmap at that topic),
  so the set, the filters and the scroll are as they were; one opened from elsewhere is read from the
  server (its topic, and whether the place's set holds it). While that is read the tab leads to
  the place, and a problem whose topics are [hidden](#hidden-topics) goes to the place. **`topic` in
  an address** is a jump to a section in a set that has one, and the Topic filter in any other.

  **The tab's tooltip names where it goes**: "Up to Sliding Window" from a problem (the topic
  of where it goes, or the set's name when that has no topic), "Up to Blind 75" with a topic or
  filters on the screen (the set's name, "All problems" for none), and none at the bare set.
  From another screen it says "Back to <title>" when it leads to the problem. There is no chip in
  the top bar, and nothing here is a route, a CLI command or an MCP tool.

  **Back is unchanged**: Alt+Left, the mouse button and the set row's ← go to the screen before,
  whatever tab it was on. The **Wiki tab**
  leads from a problem that a wiki page opened (`?from=wiki&page=<slug>`) back to that page, and
  from any other screen to the wiki; the problem's set row leads there too.
- **The complaint, step by step** (acceptance of [#384](https://github.com/anydagorg/morecode/issues/384),
  each row a test in `tabs.test.tsx`): Blind 75's roadmap, a topic, a problem, and the way back.

  | You do | You get |
  |---|---|
  | Roadmap view, Blind 75, Sliding Window; open Minimum Window Substring | the problem, with its code, and the tab says "Up to Sliding Window" |
  | press Practice | the roadmap at Sliding Window, with that problem marked **Open** in the panel |
  | press Practice again | Blind 75's roadmap with no topic; the panel's **Open problem** card offers **Continue** on it |
  | press **Continue** | the problem, with its origin and the code as it was left, the time on its clock still held |
  | press Wiki, then Practice | the problem, as it was (the place after going up: the roadmap, not the problem) |
  | open a problem from a wiki page, press Practice | Practice at the problem's topic, with it marked Open |
  | on the List with a search, press Practice | the search cleared; pressed again on the bare set, nothing changes |

- **The Open mark** is on the open problem's row in the List, beside its title (`OpenMark`), and on
  its line in the topic panel, in Roadmap and List alike. Opening another problem moves it. At the
  set with no topic selected the Roadmap's panel shows the **Open problem** card
  (`practice/OpenProblem.tsx`): its title, topic (none while hidden), difficulty, the time on its
  clock (the solve timer's, held paused while another screen is open, so "12:31 paused"; nothing when
  it has not run), and **Continue**, a link to its whole address.
- **One place** (`practice/place.ts`), for as long as the page lives: the address's query, the List's
  scroll (with the key of the list it belongs to, so a new set or filter starts at the top) and the
  graph's `scrollTop` and `scrollLeft` (with the roadmap's id). `practicePlace`, `rememberPractice`,
  `setPracticePlace` and `forgetPractice` read, write and clear it, and a place is plain data, so that
  it can be [kept after a restart](#where-you-left-off). The screen writes it as it is shown and as
  either view scrolls.
- **The open problem** (`problems/lastOpened.ts`) keeps the open problem's whole address (a `set`
  or an origin included) and its title, for as long as the page lives; the tab's tooltip says "Back
  to <title>" wherever it leads to the problem. Going to the List or the Roadmap does not forget it:
  it is replaced by the next problem opened, and forgotten only when it cannot be loaded. It is what
  the Open mark and Continue use. Pressing the tab on it sets `up` (`leaveOpen`): it stays the open
  problem, but from another screen the tab then leads to the place (`resumed`) until a problem is
  opened again. With [Open
  where you left off](#where-you-left-off) off, a new start leads to the List. One that cannot be
  loaded shows its error and is forgotten: the tab then leads to the place. [A problem](#a-problem)
  comes back as it was left. `lastOpened`, `rememberOpened` and `forgetOpened` read, write and clear
  it, and what it holds is plain data too.
- **The timer** sees the Roadmap view as it saw the Roadmap tab: another screen, which holds a
  problem's timer, while the List starts it afresh (`shell/SolveTimer.tsx`).
- **Topics** are shown in the order the server gives, the main one first, here and in a problem's
  Question tab. The topic filter finds a problem under any of them. Each topic in the table's column
  is [its drawing and its name](#topic-icons) in one element; the column cuts what does not fit, and
  the row's tooltip still holds the whole list.
- **The table draws only the rows in view**, each the theme's `ui.row.list` high, section titles
  included; a test holds a keystroke over 1,000 problems under 16 ms. A row must therefore never
  wrap.
- **Pick one**, after the filters, opens a problem that passes them and is not solved, at random
  (`GET /api/pick`). It is off when none is left.
- **Stars** (`PUT`/`DELETE /api/stars/{slug}`) show at once and are sent one after another for each
  problem; a refused one goes back to what the server last confirmed, with a message.
- **Keys:** `/` focuses the search; Up and Down move the focus through the rows' titles (Up from the
  first goes back to the search); Enter opens the focused row, or the first one from the search.
- A click anywhere else on a row opens `#/practice/<slug>`.

### Reviews

A solved problem comes back after a few days, by [the server's rule](core.md#reviews); the screens
only show what `GET /api/reviews` says, through `reviews.ts`, and work out no date.

- **The step** is on [Home](#home), not on the list: "Review 3 problems", the titles in the server's
  order, and **Start**, which opens the first (the longest overdue). Its name says which problem it
  opens. With nothing due there is no step.
- **To review** is a value of the status filter (`status=review` in the address): every problem with
  a date, soonest first, the order the server sends. The "Your best" column becomes "Comes back",
  each with its day from `dayLabel`: "1 day late", "Today", "Tomorrow", the weekday within a week,
  then the date (with its year when it is another). Late and today are in the warning colour and
  bold. A set's sections and reordering are off, as the order is the dates'. With none: "Nothing to
  review yet. Solved problems come back here after a few days." Pick one ignores it.

### Hidden topics

With **Hide topics until a problem is solved** on ([Settings](#settings)), nothing on a problem that
is not solved says what it is about. The server decides for each problem
([`topics_hidden`](catalog.md#hidden-topics)); the setting itself, read by `blind.ts`, is for what is
about a whole list. The app never says "blind mode".

- **The list.** A hidden row has no topic, in its tooltip and accessible name either. The topic filter
  goes, and a `topic` in the address is ignored. A set with sections is one list without their
  titles, and your own sets lose their reorder controls. One line says "Topics are hidden." with a
  link to Settings.
- **The order.** `inSet(list, slugs, hidden)` in `problems/filters.ts` is the one function for it: the
  set's own order or the pack's and, while topics are hidden, easiest first and then by title. The
  table, the [arrows](#a-problem), "n of m" and the Next button after Accepted all use it. It does not
  look at the status, so solving a problem on the way moves none.
- **A problem.** One pill, "Topic hidden" with **Show**, whether it has one topic or four, and no
  Related reading; Alt+W does nothing. A [`wiki:` link](#wiki) in the Markdown of the Question reads
  "[topic hidden]". Show brings all of it back until the problem is left, and does not change the
  setting. Hints and Solution are as ever.
- **A problem that is due** for [review](#reviews) counts as not solved, so its topics are hidden
  again from the day it comes back until it is accepted.
- **When a Submit is accepted** (`onSolved` in `workspace/runs.ts`), the page shows the topics at once
  and the list, if it is open, asks again: a run can end after the user has gone back to it.
- **When the switch is pressed** (`onBlindChange` in `blind.ts`), the screen behind the settings
  follows at once: the list, the roadmap's link, and an open problem with its place in the set. Of the
  problem only `topics_hidden` is read again, so the editor, the tab and a run stay. Hiding also
  closes the wiki beside it, and hides again what Show had brought back.
- **The roadmap**, the wiki and Progress are about topics, not about a problem, and hide nothing, but
  the roadmap's panel loses **Show in the list**. Progress's recent submissions name no topic.

`screens/HiddenTopics.test.tsx` goes over every place an unsolved problem is drawn.

## Where you left off

The app opens on [Home](#home). With the setting `remember_place` on, which is the default, the
place the [Practice](#practice) tab remembers (the List and the Roadmap share one) is also kept across
a restart, and the tab leads to it again. The setting is the server's, like the others
(`GET`/`PATCH /api/settings`, `morecode config set remember_place off`, the MCP tool
`update_settings`), and the switch is **Open where you left off** in [Settings](#settings), Practice;
its words are about Practice. The place itself is the browser's: they are in `localStorage`
under one key, `morecode.places`, as the split sizes and the theme are, so the server never sees them
and the CLI and MCP have nothing to keep. All of it is in `shell/keptPlaces.ts`.

- **What is kept.** One JSON object: `v` (the version, 2), `opened` (the open problem as
  `lastOpened` holds it: its address with the whole query, so a `?set=` or an origin such as
  `?from=roadmap&roadmap=…&topic=…` comes back with it, its title, and `up` once the reader went up
  from it) and `practice` (the
  [place](#practice): `search`, the address's query, so the view, set, filters, topic and roadmap;
  `list`, the List's scroll with the key of its list; and `graph`, the roadmap's id and graph scroll).
  An older `tab` is ignored: which tab was last no longer decides where the app opens. Each
  remembering screen says that a place changed (`screens/placeChange.ts`); a change is written when
  it has settled for a quarter of a second, and at once when the page is hidden or closed, so
  scrolling does not write for each pixel.
- **Version 1** (0.5.0 nightlies up to `20261216.2`) kept `list` (the Problems tab's address and
  scroll, under `/problems`) and `roadmap` (its id, topic and graph scroll), one place for each tab.
  It is converted when it is read (`readKept`), so that a place kept before an update is not lost, and
  the next write is version 2. The List's address and scroll carry over, the roadmap's id and graph
  scroll with them, and the open problem moves from `/problems/<slug>` to `/practice/<slug>`. The
  place opens on the List, unless the List was never touched (no set, no filter, at the top) and the
  Roadmap was (a topic, a scroll, another roadmap): the Roadmap was then where you were, so it opens
  on the Roadmap, with its topic. The roadmap's topic is dropped when the List was the place, since
  on the List a topic is a filter. A version this build does not know is no place at all.
- **Switch on.** The page learns the setting from `GET /api/settings` at start (the shell reads it,
  as it does the theme) and from the switch. Nothing is written before the start has read what was
  kept (`startedPlaces`): an app opened at `#/` or `#/home` restores first; one opened at any other
  address has nothing to restore and writes from then on.
- **Switch off.** Nothing is written, and the key is removed at once, when the switch is turned off
  and at each start that finds it off, also when the CLI or an agent turned it off. The tabs still
  remember in memory for as long as the page lives, as they did.
- **The start** is `#/`, which is `StartPlace`. It always goes to `#/home`. With nothing kept it goes at
  once. Otherwise it reads the setting (off: nothing is restored), checks the places against the packs
  and fills the tab's memory (`restorePlaces`), and then goes: the Practice tab leads to the open
  problem, or, when the reader had gone up from it (`up`, kept with it), the place with its view,
  set, filters, topic and scroll. The check is
  `GET /api/sets`, `GET /api/roadmaps` and, for the open problem, `GET /api/problems/<slug>`. A
  browser that is reloaded at `#/home` has no `#/` to go through: the shell restores the same way
  behind Home and the tabs are asked again when it is done.
- **A place that is gone** is dropped, with no error and no message: a problem that is no longer in
  the packs, or one whose `?set=` or origin roadmap is gone, is not remembered; a list of a set that
  was removed leads to the whole list (no filters, at the top, the view kept); a roadmap that is gone
  is dropped with its topic and its graph, and the Roadmap then shows the first roadmap; with no
  roadmap in any pack, the view is the List. Storage that holds anything else than a place of this version, or
  cannot be read, or a check that fails, is the same as no place at all. The next change writes over
  it.
- **Not kept**, out of scope: places per area, Home, Progress, Wiki and the Practice tab of a later
  release; the quick panel has no switch for it.

## Problem sets

The packs' sets, which are read-only (`pack` names the pack), and your problem sets (`pack` is null).
`problems/sets.ts` holds the requests: writes go one after the other, and a read waits for the writes
before it.

- **Menu** (`SetMenu.tsx`). The button shows the picked set's name (or "All problems") and opens a
  menu in its place: **All problems**, then **Built in**, then **Yours**, each set with its name, a
  progress bar and "solved of total" from the `counts` of `GET /api/sets`, and **New problem set** at
  the bottom. A group with no set in it is left out. The choice is the `set` parameter of the hash. A picked set is read with
  `GET /api/sets/{id}` (`problems/useSet.ts`) and the table shows its problems in its order, with its
  sections as title rows. The other filters apply inside it and "Clear filters" keeps it. Picking a
  set closes the menu and gives the focus back to its button; New problem set asks for the name in
  the menu and shows the new set. Enter, Space or Down opens it on the picked set; Up, Down, Home and
  End move; typing a letter goes to the next name that starts with it; Enter picks and Escape closes.
  The table's keys are off while it is open. It scrolls by itself when it is higher than the window
  and fits at 360 px, where the bars go and the counts stay.
- **Order** (`inSet` in `filters.ts`): the one place the order of a set is worked out, used by the
  table and by a problem's arrows. It is the set's own order (the pack's order for All problems); a
  problem no pack has now is skipped and not counted; the other filters and the status never change
  it.
- **Header** (`SetHeader.tsx`): "n of m solved" and the same for each difficulty, over the whole set.
  One of your sets also has Rename and Delete (which asks first), and lists the problems no pack has
  now, to take out. A built-in set offers no edit controls.
- **Save to a problem set** (`ListsPopover.tsx`), from a problem's row and from the problem page's
  header: headed "Save to a problem set", a checkbox for each of your sets (never a built-in one)
  and **New problem set**. `GET /api/sets` does not say what each holds, so it reads each of yours.
  It is drawn on `<body>`, as a table cell would clip it; Escape, Tab past either end and a click or
  scroll elsewhere close it. The row's button is an icon alone, with the tooltip "Save to a problem
  set"; the header's has the word Save as well.
- **Reorder** (your sets only): drag a row, use its up and down buttons, or press Alt+Up and Alt+Down
  anywhere on it. With other filters on, a move goes past the next problem shown. The move shows at
  once (`moved` repeats the server's rule), then the set is read again, so a refused one goes back.

## Roadmap

The Roadmap is the second view of [Practice](#practice), `#/practice?view=roadmap&roadmap=<id>` (the
first roadmap of `GET /api/roadmaps` without an id): `screens/practice/RoadmapView.tsx` with its parts
in `screens/roadmap/`. `GET /api/roadmaps/{id}` is read each time the view is opened, as no event
announces a change of progress.

- **Graph** (`Graph.tsx`), SVG: a node for each topic with its [drawing](#topic-icons), its name and
  a bar of the share solved, a done topic in the success colour, a line from each prerequisite. The
  drawing is 22 px above the name, and both are centred on the node's axis; `layout.ts`'s
  `nodeParts` gives the icon, each line's baseline and the bar for a one- or two-line name, so the
  node's parts are never placed with numbers of their own. It is drawn in pixels and never scaled:
  larger than its area, it scrolls there, and the page does not scroll sideways.
- **Layout** (`layout.ts`, from the server's [layers and positions](catalog.md#roadmaps)): a layer is
  a centred row. A node is 116 × 80 px; four fit beside the panel in the app's smallest window
  (800 px). A line bends only between rows, and one that skips a layer crosses it in a free space
  between boxes; a property test holds that no line runs through a box.
- **Where it is left** is Practice's [one place](#practice), not one of its own: the roadmap, the
  selected topic and the filters are in the address, and the graph's `scrollTop` and `scrollLeft` in
  `practice/place.ts`, written as the graph scrolls (`GraphView`). The Practice tab leads back to it
  from another screen, and pressed on the Roadmap it goes [one level up](#practice) (the topic
  first).
- **Selection** is in the hash (`topic=<name>`, with the rest of the query kept), written with
  `replace`, so Back from a problem restores it. Each node is a link labelled like "Trees, 3 of 15 solved": Tab goes by layer, then
  position, and Enter selects.
- **Within a set.** The view asks with the set of the address (`set=`), so a node's bar and label and
  the panel say "3 of 4" of that set's problems, and the panel lists only those, in the topic's own
  order: "3 of 4 in Blind 75 · after Two Pointers" (under All problems, "3 of 6 solved", as before).
  `screens/roadmap/dim.ts` dims a node, still a link and with its reason in its label, when the set has
  no problem under it (only with a set: under All problems an empty topic is drawn as it always was),
  or when the filters leave none of its problems; `Practice` tells the view which slugs they let
  through. The panel's list is narrowed by the same filters (the counts stay the set's), and says so
  when none is left. With no topic selected the panel adds, when `set.unplaced` is more than 0, "2
  problems of Blind 75 are on no topic here."
- **Panel** (`TopicPanel.tsx`): the topic's drawing and name, "n of m solved", "after
  <prerequisites>", its problems with status and difficulty (each opens a problem; Up and Down move
  between them), **Related reading** and **Show in the list**, which is the List | Roadmap switch with the topic
  kept. Below
  760 px it goes under the graph. The panel lists and counts the problems whose [main
  topic](content.md#topics) it is; on the List a topic filters by any topic (or goes to the topic's section), so it can list more,
  and nothing says the two are equal.
- **Related reading** links the [wiki](#wiki) pages whose `topics` name the topic, its overview first,
  then the others that belong to it, then those that explain it too, and is left out where there are
  none. `GET /api/wiki` is asked once for the screen, not for each topic; if it fails, the roadmap is
  shown without it.

Nothing is locked: every topic can be opened.

## Progress

`#/progress`: `screens/Progress.tsx` with its parts in `screens/progress/`. It reads `GET /api/stats`,
`GET /api/submissions?limit=10` (and `GET /api/problems` for the titles and `GET /api/roadmaps/{id}`
to know which roadmap has each topic), each on its own: if one of the stats or the recent
submissions fails, the other still shows. The server sends every number; the screen only lays them
out (bars are shares of the numbers given).

- **Solved** (`Progress.tsx`): "42 of 152 problems" with the number large, then Easy, Medium and Hard
  in their colours, a bar of the share solved, and "18 of 29".
- **Last 12 weeks** (`WeeksChart.tsx`, `weeks.ts`): SVG drawn in the app, no chart library. A bar
  for each week: new at the bottom in the accent, reviewed above it in the warning colour with a
  small gap between the two; the legend names them. The quiet scale has at most three lines from 0
  in whole numbers and fits the highest week (`weekScale`: 10 gives 0, 5, 10; 40 gives 0, 25, 50).
  Dates are under every fourth week and "Now" under the last. Each week is a button over its
  column: pointing at it or focusing it shows "Week of 26 October: 4 new, 2 reviewed" above the bars.
  Tab stops at the chart once, at this week or the one last looked at, and Left and Right (Home and
  End) move between weeks. The SVG is hidden from screen readers; a `.mc-sr-only`
  table under it gives the same 12 weeks as Week, New, Reviewed. `ui/scripts/themes.test.mjs` holds
  the accent and warning colours apart on the card and from each other in every theme, for red-green
  colour blindness too.
- **Topics to work on** (`TopicsTable.tsx`): a table of the ranked topics only, in the server's
  order (weakest first), with each topic's drawing and name, solved ("5 of 6"), right first time
  (an accent bar and "2 of 5") and usual time ("31:00", or "–"). Under it, "A topic is ranked once
  you have solved three of its problems."; with none ranked, that line alone. A topic is an
  `<a>` to the first roadmap that has it (`#/practice?view=roadmap&topic=<name>`, or with `&roadmap=<id>` when that is not the first of all), and a click anywhere on the row goes there too; a topic in no roadmap is plain text. It does not look at the hide-topics setting (#327): it
  is about topics, not about a problem. At narrow widths the table gives up the usual time column
  (container below 640 px) and then the right-first-time column (below 440 px) before anything
  scrolls sideways.
- **Recent submissions** (`RecentSubmissions.tsx`): the newest ten Runs and Submits, each a link to
  its problem, with the verdict, the problem's title (its slug when no pack has it now), the solve
  time when one was kept, and when ("2 hours ago", "Yesterday" for the calendar day before, or the date). If they fail to load,
  the section says so with Try again and the stats stay.
- **Before the first solve**: "Nothing solved yet. Your progress will show here." and an **Open the
  Roadmap** link; if anything was run or submitted, the recent ones are under it still. No streaks,
  goals or missed days are said.

`npm run dev:mock` opens with a full history (`?progress=full`), and `?progress=empty`,
`?progress=single` and `?progress=stress` before the `#` give the empty one, one solve, and a week of
40 with a very long topic name.

## A problem

`#/practice/<slug>`: `screens/Workspace.tsx` (its layout keeps the name) with its parts in
`screens/workspace/`. It loads the problem and its draft together
(`GET /api/problems/{slug}`, `/api/drafts/{slug}`); a failure is an error state with Try again.

- **A review starts empty.** When the problem is due and its review not yet started
  (`GET /api/reviews/{slug}`, read with the problem), opening it, from Start, a row, an arrow, the
  Roadmap or an address, first sends what the [draft saver](#the-draft-is-never-dropped) still has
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
  **Wiki** panel with the page ([the Wiki screen's](#wiki) page view), its own **Open in Wiki** and
  **Close**, and a page area that scrolls. **Related reading**, a [`wiki:` link](#wiki) in the
  statement, hints or solution, and Alt+W open it (Alt+W at the page last read beside this problem,
  or at its first); Alt+W and Escape close it, after an open popover, dialog, tooltip or lint panel
  has taken Escape. Opening moves the focus to its heading and closing gives it back; the page and
  its scroll position stay while the problem is open. A `wiki:` link inside it stays in it, at its
  section when it names one; **Open in Wiki** opens `#/wiki/<slug>`, and a modified click on such a
  link is the browser's, so the full page opens as it does anywhere. Below 760 px it stays under the
  problem and above the code, capped at 420 px, and scrolls rather than pushing the code away.
- **Left** (`LeftPane.tsx`): the **set row** above the tabs, then Question, Hints (one fold each),
  Solution and [Submissions](#the-submissions-tab). A hidden panel stays mounted, so its folds are
  kept. The Question's pills are the difficulty, then [each topic](#topic-icons) with its drawing:
  the main one (`topics[0]`, the one the roadmap counts the problem under) first, on the accent's
  soft background with the accent's text; the others keep the pill's quiet look. `topics` may be
  empty. Under the statement, **Related reading** links the problem's [wiki](#wiki) pages (its
  `wiki`), where there are any, and each opens in [the panel](#a-problem).
- **Set row** (`LeftPane.tsx`, `workspace/setNavigation.ts`): shown when the address has `set`: the
  set's name as a link back to its list (to where that list was last left, filters and scroll
  included, when it was this set; `listView.ts`) on the left, and previous, "n of m" and next on the
  right. The name is cut with an ellipsis and holds the whole of it in its tooltip; the numbers are
  never cut. `?set=<id>` picks a set and `?set=` (present and empty) is All problems, whose row says
  "All problems" and follows the pack's whole list. Without `set` or an origin (below) there is no
  row, and the question keeps its space: a problem opened from a typed address is in no set. A set
  that does not exist or does not hold this problem shows no row either and no error. The arrows follow [the set's order](#problem-sets), whatever the filters and status
  say; a problem no pack has now is skipped and not counted. At the first problem previous is off,
  at the last next is off; an off arrow can still be reached with the keyboard and its name and
  tooltip say why. An arrow's name and tooltip are "Next: <title> (Alt+N)" and "Previous: <title>
  (Alt+P)". **Alt+N** and **Alt+P** do the same wherever the focus is, the editor included, caught
  before the editor as Alt+W is, and do nothing at an end or where there is no row. Each arrow adds a
  history entry. Moving flushes the draft through `drafts.ts` before the next problem opens, a Run or
  Submit under way carries on (`runs.ts`) and is shown when the problem is opened again, and the
  [timer](#the-timer) resets as leaving a problem does. The full Wiki screen's **Back to <title>**
  keeps the set or the origin.
- **Origins** (`problems/origin.ts`, read in one place, `readOrigin`, and written by `problemPath`):
  a problem opened from somewhere other than a set says so in its address, as a plain query string:
  `?from=roadmap&roadmap=<id>&topic=<name>` (the Roadmap's topic panel; counted within a set it adds
  `&in=<set id>`, as `set` would be the older origin, and an address without `in` is All problems),
  `?from=wiki&page=<slug>`
  (a wiki page's Problems), `?from=progress` (Recent submissions) and `?from=review` (the review
  card's Start). With a `set` in the address the set wins; an unknown `from`, or one without what it
  needs, is no origin. The same set row (`useProblemSetNav` takes the origin as well) then says
  where it came from, with a "←" before the name and the kind after it, and the "←" leads back there:
  - a **roadmap topic**: "← Sliding Window · roadmap", the position and the arrows (Alt+P, Alt+N)
    over the topic's problems in the order the panel shows, and after Accepted "Sliding Window · 2
    of 5 solved" with the topic's next unsolved problem. Opened from a topic counted within a set,
    the row says "← Sliding Window · Blind 75 roadmap" and the position, the arrows and the progress
    are of the topic's problems in the set (read with `?set=`), so Next stops at the last of them.
    Back is `#/practice?view=roadmap&roadmap=<id>&topic=<name>`, with `set=<id>` first when there is
    one. A
    problem the topic no longer lists keeps the way back and has no arrows; a roadmap or topic that
    does not exist gives no row;
  - the **wiki** ("← <page title> · wiki", back to the page), **Progress** ("← Progress") and a
    **review** ("← Home · review", back to Home) have no order of their
    own: the row is the way back only, there are no arrows or Alt+N and Alt+P, and Accepted says
    nothing more (a review has its own).
  The arrows and the Accepted button keep the origin in the address. The tab that is lit does not
  depend on the origin: it is Practice.
- **Markdown** (`Markdown.tsx`): GFM, no raw HTML. Nothing is fetched: only a `data:` image is drawn,
  whether written in the text or one of the [pack's](content.md#images), found by its path in the
  problem's `images`. An image online is a link, any other shows its alternative text. A
  [`wiki:` link](#wiki) opens that page in [the panel](#a-problem), and web links open outside it;
  any other link does nothing, as the hash holds the app's route. The video is a link with the
  problem's title, and plain text while the browser says it is offline.
- **Header** (`CodePane.tsx`): the star (the Practice screen's `useStars`),
  [Save to a problem set](#problem-sets), the save state, [the timer](#the-timer), Reset (asks
  first), Format, [Run and Submit](#run-and-submit). The [console](#the-console) is under the editor.
  While the draft is saved its state is a check mark alone, named "Code saved" for a screen reader
  and in its tooltip; "Saving…" and "Not saved: …" keep their words. The bar stays on one row at
  1280 px with the timer running and within two rows at its smallest width: in a narrow code pane
  (a container query at 740 px) the star loses its word before Save does.
- **Editor** (`CodeEditor.tsx`): CodeMirror 6, its looks in `editorTheme.ts` from `--mc-*` variables.
  Its [keys](#editor-keys) are VS Code's, and its [completion list](#completion) offers names
  offline, with no type inference. No label names the language. A test holds a keystroke in
  300 lines under 16 ms. The **status line** under it has the cursor's line and column, the
  indentation, and the [code's size](#text-sizes) between − and +; a press on the size goes back to
  the default. A change of size keeps the line at the top of the view where it is.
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
| The problem and the code | the problem's column | 44 %: at 1280 px the header is on one row | `morecode.workspace.split` |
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
the next and previous problem of [the set row](#a-problem), and Ctrl with +, − and 0 sets the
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

After an Accepted Submit in a set, the console's result shows "<set> · <solved> of <total> solved"
and **Next: <title>**, leading to the next problem after this one that is not solved, round to the
start of the set when there is none after it. With every problem solved it shows the count without a
button; All problems (`?set=`) is counted the same way, and with no `set` in the address it shows
nothing. The set is read again after an accepted Submit,
so the count includes the problem just solved.

After any accepted Submit, `ReviewDate.tsx` reads the problem's review again and says when it comes
back: "Comes back in **21 days**, on 4 January.", "Comes back tomorrow, on …", with the reasons after
a struggle ("…: the solution was opened."), "Finished. It does not come back." at the end of the
steps, and "It does not come back: you chose never." The sentence is a status region. **Change** is
a menu (arrows, Home, End, Escape and Tab, as a menu does): Tomorrow, In 3, 7 or 21 days, Never, and
The app's choice, which goes back to the rule's date (`PUT /api/reviews/{slug}` with `1d`, `3d`,
`7d`, `21d`, `never` or `auto`). The line changes at once and goes back, with "Could not change the
date: …", if the server refuses. In a review, it says "1 more to review today" with **Next:
<title>**, the first left of today's queue, in the place of the set's count and Next; with none left
"No more reviews today."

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

`Console.tsx` is folded away until a run, with two views:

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
- **Test cases** (`CasesEditor.tsx`): add, edit and delete the user's cases, one JSON value for each
  parameter. There is no route to change a case, so an edit adds the new one and deletes the old one:
  it moves to the end of the list.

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
a hint**), choosing the Solution tab, and opening a Run, Submit or Not run row are noted with
`POST /api/reviews/{slug}/opened`; the server decides which make the solve a struggle, which brings
the problem back in 3 days. A failed note is silent. Only what the user does is noted: a tab or fold
brought back as it was left is not. In a review with older code in the list, one line above it says
"Opening older code now brings this problem back in 3 days." until such code is opened.

### The draft is never dropped

`drafts.ts` keeps one `DraftSaver` for each problem for as long as the page lives:

- A change is sent 500 ms after the typing stops, one request at a time, and at once when the window
  is hidden, the problem is left or the page closes.
- A failed save is sent again after 1, 2, 4, then every 8 s, whether or not the problem is still on
  screen; the header says "Not saved" with **Retry now**. A refusal that would only be repeated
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
another screen holds it, and `workspace/Timer.tsx` draws the header's group and the zero strip. Opening
a problem starts nothing. The timer counts with the difference between two `performance.now()`
readings, never by adding up ticks: a throttled hidden window loses no time, and the clock that
does not run while the machine sleeps counts no sleep. A countdown that reached zero while hidden
is at zero with the time it had there when it is seen again.

The header's group, before Reset, Format, Run and Submit: play or pause ("Start the timer" /
"Pause the timer"), the time (`role="timer"`, named "Solve timer", `00:00` first and `h:mm:ss`
from an hour), **Reset the timer** once there is a time on it, and the down arrow ("Timer options",
`aria-expanded`) that opens the popup. Running is the accent's border, soft background and time;
a countdown at zero the warning's colours; an Accepted submission the success colours, with a
check for **Start again**. The popup (270 px, under the header, right aligned) switches
Stopwatch | Countdown. A stopwatch counts up until it is paused or an Accepted Submit freezes it;
a countdown runs from 15, 25, 45 or a number from 1 to 600 minutes and shows what is left. Changing
the mode or the minutes resets the timer; Escape or a click elsewhere closes it. At zero a
countdown stops, and a strip under the header in the warning colours says `Time's up: 25 minutes.`
with **5 more minutes** (the countdown grows and runs again), **Keep counting** (a stopwatch
onwards from the total elapsed) and **Reset**. The code is never locked.

Submit sends the timer's elapsed whole seconds as `elapsed_seconds` when it has any time on it,
and freezes the value at the press, not when the judge answers. The best is read before the new
time is sent, so an Accepted Submit says `Solved in 14:02, your first time.`,
`Solved in 14:02, a new best (it was 18:08).` or `Solved in 14:02. Your best is 12:30.`; one with
no timer time says the timer was not running, so no time was saved. Any other verdict leaves the
timer as it was, still running.

**The timer waits for you.** Leaving a problem for any other screen (the Wiki, the Roadmap view, any
added later) pauses it, and back on the same problem the time is still paused and does not resume by
itself. The list of problems and another problem reset it, from wherever they are reached. A
countdown at zero is kept the same way, and still asks what to do when the reader is back. The
[settings dialog](#settings) and the wiki panel that a problem may show are not screens: the timer
goes on.

The Wiki screen says that it holds a time: `wiki/WikiTimer.tsx` shows above the page, on the
accent's soft background, `Timer paused at 12:34.` with **Back to <problem title>**, which leads to
the problem's address as it was left, its set included, as [the Practice tab](#practice) does.

## Wiki

`#/wiki/<slug>?`: `screens/Wiki.tsx` with its parts in `screens/wiki/`. The list of pages is on the
left, and the open page or the home on the right; below 760 px the list and a page take turns (the
list then stands for the home), and a page links back to **All pages**. The pages are read only. The
page itself (`WikiArticle.tsx`, with `useWikiPage` for the request) is [the panel's](#a-problem) too;
only this screen's wrapper (`WikiPage.tsx`) draws **Back** and the page's topic.
Above either, `WikiTimer.tsx` holds [the paused timer](#the-timer) of the problem that was left.

- **By topic** (`topics.ts`). `GET /api/wiki`, asked once, gives the pages in [the order to read
  them](catalog.md#the-wiki); the screen groups them by the topic each belongs to, the first of its
  `topics`, and sorts nothing. The pages about no topic are "Basics", with a book for a
  [drawing](#topic-icons) (`TopicMark.tsx`). An overview is called "Overview" among its topic's
  pages, and by its title anywhere else.
- **The list** (`WikiIndex.tsx`) has every topic with its number of pages, one open at a time.
  Opening one goes to its overview (its first page, if it has none) and clicking it again closes it;
  following a link to a page opens that page's topic. The search looks at every page, and opens each
  topic it finds one in: it filters in the page by the [Practice](#practice) screen's rule
  (`nameMatcher` in `problems/filters.ts`) over the topic and the title, which is the server's. Its
  keys are that screen's, through topics and pages alike, but Up and Down are taken only from the
  search and the list, as in a page they scroll it. The search text is kept while pages are read, not
  in the URL.
- **The home** (`WikiHome.tsx`), `#/wiki`: every topic with the line its overview gives it, linked to
  the overview, and links to its other pages.
- **A page** (`WikiArticle.tsx`, with `WikiPage.tsx` around it here) is `GET /api/wiki/{slug}`: its
  [Markdown](#a-problem) with its `images`, the problems it walks through with their status (each
  opens a problem), the pages that link to it, and at the bottom the `previous` and `next` page of
  the topic (`Beside.tsx`), which in [the panel](#a-problem) stay in the panel. All of it comes with
  the page, so it needs no list beside it. **Back** is there for the desktop app, which has no other
  button for it.
- **Mark as read** (`ReadMark.tsx`). The end of a page (`.mc-wiki-end`) has a **Mark as read**
  button, then the `previous` and `next` page; so does the page in [the panel](#a-problem). Pressing
  it is `PUT /api/wiki/{slug}/read` and the button then says "Read on 16 December" (the year too when
  it is not this one), in the success colours; a second press is `DELETE` and it goes back. The
  button shows what the server answered, so it is never marked when the request failed: a refusal
  is said beside it, and it stays as it was. The mark is the page's own, not the problem's. It is
  [`read` and `read_at`](api.md) of every page, so the page needs no other request; the list does
  not show it yet.
- **Visuals** (`visual/`). `Markdown` draws an image that is one of the page's
  [`visuals`](content.md#visuals) where it stands. `Visual.tsx` is the player (the picture, its
  caption, Play, Back, Next and a slider, and the code with the step's lines marked) or a still
  drawing; `Picture.tsx` draws the four kinds for both, and `visual.css` gives each mark its colour.
  - Nothing plays by itself. Play goes to the next step at once, then every 1.7 s (`STEP_MS`); any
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
- **Links** (`links.ts`, `WikiLink.tsx`). `wiki:<slug>` is `#/wiki/<slug>`; what is no slug is plain
  text. In a problem it opens [the panel](#a-problem); elsewhere it is a route. A modified click is
  the browser's, so the full page opens as it does anywhere. `wiki:<slug>#section` also scrolls to
  the heading and focuses it, in the page or in the panel, never the window. A section is the
  heading's text as GitHub names it: lowercase, without punctuation, a hyphen for each space ("When
  to reach for it?" is `when-to-reach-for-it`); a repeated heading gets `-1`, `-2`.

## Topic icons

`topics/TopicIcon.tsx` holds one drawing for each topic of the bundled NeetCode roadmap, keyed by
the topic's name, which is the name the pack writes: a drawing is never found by a slug, an
abbreviation or a hue. Any other topic, such as a user's pack may have, gets the open frame, so a
name is never left without its drawing. The drawings are the approved sheet's, copied as they are:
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
  `scripts/topic-icons.test.mjs` reads the bundled roadmap's `packs/neetcode-150/roadmaps/neetcode.toml`
  and fails until each of its topics has a drawing, so adding a topic to the roadmap names the
  drawing that is still missing. It never copies a list of names.
- The 18 names are in `TOPIC_ICON_NAMES`, and `hasTopicIcon(name)` is what a screen may ask.

The icon is decoration, always with the name and never instead of it: every one is `aria-hidden`
with no label, so a heading, a pill, a row or a link keeps the accessible name it had. It is 22 px
in a roadmap node, 15 px beside a name in the problem list and the problem page's pills, 16 px in the
wiki's list, 28 px on the wiki's home, and 18 px above a wiki page's title and beside the roadmap
panel's heading. The roadmap's geometry is in `screens/roadmap/layout.ts` (`NODE`, `ICON`, `LINE`,
`BAR` and `nodeParts`), so the node's icon, its name's baselines and its bar are placed once.

## Settings

A modal dialog over the screen you are on (`shell/SettingsDialog.tsx`), with `screens/Settings.tsx`
in it. The screen stays mounted and dimmed behind it: nothing is loaded again or reset, a run goes
on, and so does [the timer](#the-timer). Only the [topics switch](#hidden-topics) changes what it
shows. It reads `GET /api/machine` and `GET /api/agents` each time it opens; the theme
and the text sizes are already in use by then. There is no setting for how many runs go at once or
how much memory they take: the server picks both ([core.md](core.md#limits)). Changes apply and are
saved at once, so there is no Save or Cancel.

- **Sections.** A menu on the left (`Settings sections`) shows one section at a time: Appearance
  (the theme and the text size), Practice, Agents, Updates (the desktop app's only) and This
  machine. It opens at Appearance. The menu's current item has `aria-current`.
- **Size.** 960 px wide and 760 px high, both at most the window less a margin, the same for every
  section so that the menu does not move. At 760 px and below it fills the window and the menu goes
  above the section, two items to a row. The title and the close button stay in view; the section
  scrolls under them.
- **Opening.** The quick panel's **All settings** and links (`SettingsLink`, which names a section:
  the sandbox notice's opens at This machine, the list's "Change in Settings" at Practice) open it
  without changing the address or the history. A link opens the section that holds the one it
  names, and that section's heading takes the focus. `#/settings` still works: it replaces itself
  with where you last were, or the list, and opens the dialog over it.
- **Closing.** The close button, Escape, or a press outside it. A press that began inside, such as a
  drag of the code's slider past the edge, does not close it. The focus goes back to what opened it.
  The dialog is not a place in the history: the browser's Back and Forward move the screen behind
  it, and it stays open.
- **Modal.** It is an HTML `<dialog>` opened with `showModal()`: the focus goes into it, Tab goes
  round inside it, and nothing behind it can be clicked or read by a screen reader.
- **Shortcuts.** While it is open the app's shortcuts do nothing: Ctrl+Enter, Ctrl+Shift+Enter,
  Ctrl+S, Alt+W, `/` and the arrows of the lists. The [text size](#text-sizes) keys go on working,
  and their note shows over the dialog. A shortcut caught on the window or the document is attached
  with `listenKeys` (`shell/shortcuts.ts`), which keeps it quiet while a modal dialog is open:
  **a new one uses it too.**

- **Theme**, in Appearance. The cards are `system` and each folder in `themes/`, each with a small
  picture of the app drawn in that theme's own colours (`settings/ThemeLook.tsx`); Follow the system
  shows Paper and Paper dark side by side. A pick applies at once and is saved with
  `PATCH /api/settings`; if the server refuses it, the previous theme comes back and the refusal is
  shown (`useThemePick`, `settings/hooks.ts`, which the quick panel uses too).
- **Text size** (`settings/TextSize.tsx`), in Appearance. The app's text as five buttons, the code
  as a slider and the status line's − and +, a preview of both, one line on the keys, and **Back to
  the default sizes**. A change applies at once and is saved ([Text sizes](#text-sizes)). The button
  pressed stays under the pointer while the section around it grows.
- **Practice** (`settings/Practice.tsx`). Two switches. **Hide topics until a problem is solved**
  ([what it does](#hidden-topics)), and under it **Open where you left off** ([what it does](#where-you-left-off)),
  with the note "After a restart, each tab opens where you left it: the list's set and filters, the
  roadmap's topic, the problem you had open." Like the theme, each changes at once and goes back,
  with the reason, if the server does not save it (`useBlindSwitch` and `useRememberPlaceSwitch`,
  `settings/hooks.ts`; the quick panel uses the first only). The menu's note for the section is
  "Hidden topics, where you left off".
- **Agents** (`settings/Agents.tsx`). How to add MoreCode's MCP server to an agent, from
  `GET /api/agents` ([cli-mcp.md](cli-mcp.md#adding-it-to-an-agent)): a tab each for Claude Code,
  OpenCode and Other (the arrow keys move between them), each step under what it is for, with
  **Copy**. Copy writes the text to the clipboard and says Copied; where the clipboard refuses, it
  selects the text and says to press Ctrl+C. When the server runs from an AppImage (`link`), the two
  commands that link it as `morecode` come first, copied together. Then the
  [last use by an agent](cli-mcp.md#the-last-use-by-an-agent): "Last used by an agent 5 minutes
  ago, claude-code, calling list_problems.", or "No agent has used MoreCode yet." It adds nothing
  to an agent and makes no link: both are copied and run by hand.
- **This machine.** Cores, memory and the scheduler's load as three tiles, each saying when a cgroup
  limits it; the sandbox level as a badge (Full, Container or Degraded) with a line on what it
  means, its layers, and `report` under "Full report".
- **Updates** (`settings/Updates.tsx`), only with the [desktop bridge](desktop.md#the-bridge)
  (`useDesktop()`); in a browser, Docker or `dev:mock` there is no section. It shows the version
  running (`appVersion`), when it last checked, and one line on what the shell is doing (its state,
  or why updates are unavailable). The check toggle and the channel (Stable or Nightly) call
  `setSettings` and show what the shell answers. With `forcedOff` (`MORECODE_UPDATES=off`) the toggle
  reads off and cannot be changed, and says why. **Check now** calls `check()` and shows its answer,
  or why the check failed, and is off unless the state allows a check. The section subscribes to
  `onState` while it is shown, and stops when another is picked or the dialog closes.

Its styles are in `screens/Settings.css`, with `--mc-*` variables only.

### The quick panel

What the top bar's **Settings** button opens (`shell/QuickSettings.tsx`): a small panel under it,
right-aligned with it and kept inside the window, with what is changed most often. Its button says
whether it is open (`aria-expanded`).

- **What it holds.** The theme, as a chip for each choice with a round swatch of its colours; the
  app's text, a step smaller or larger (90% to 150%); the code, with the status line's
  [− and +](#text-sizes); **Hide topics until solved**, which can be pressed once the setting is
  read; and **All settings**, which closes it and opens the [dialog](#settings), whose focus then
  goes back to the Settings button. Each change applies at once and is saved, as in the dialog, with
  the same hooks, and a refusal shows in the panel.
- **Opening and closing.** The focus goes to the theme in use. Escape (which nothing behind it
  gets), Tab past either end, a press anywhere else, the button again, and a resize close it.
  Escape and Tab give the focus back to the button.
- **Not modal.** It is a `role="dialog"` popover, not a `<dialog>`: the screen behind it can still
  be used, and the [problem list's keys](#practice) leave it be, as they do every popover.

## Text sizes

Two settings that never change each other: `code_size_px`, the text of the editor and of nothing
else (10 to 28, 13 by default), and `app_text_percent`, all other text, code samples and results
included (90, 100, 110, 125 or 150). `theme/sizes.ts` has the values; the server refuses any other.

- **Shortcuts** (`shell/TextSize.tsx`). Ctrl/Cmd with +, − or 0, and Ctrl/Cmd with the wheel, which
  is also what a pinch on a touchpad sends, change **what the pointer is over**: the code over the
  editor and its status line (`data-zoom="code"`), the app's text anywhere else. With the pointer
  out of the window the focus decides. The new size shows for a moment over what changed. They are
  caught on the window, so the browser's own zoom, which would enlarge both, is not reached; the
  desktop window has none ([desktop.md](desktop.md#the-window)). They work with the
  [settings dialog](#settings) open.
- **Saving** (`shell/sizeSaver.ts`). One `PATCH /api/settings` 300 ms after the last change, and at
  once as the page closes. What the server does not take stays on screen and is sent again with the
  next change; Settings says why. As with the theme, a copy in `localStorage` spares the next start
  a jump, and the settings win over it.
- **The app's text** is the theme's, scaled: `withTextSize` multiplies `ui.text`, `ui.leading`,
  `ui.control` and `ui.row`, so `useTheme().theme` and the `--mc-*` variables agree (the problem list
  counts on the height of its rows). Spaces stay, so that more fits. A length written in a stylesheet
  that has to grow with the text (an icon, a column of a table) is
  `calc(15px * var(--mc-text-scale))`. The roadmap and the wiki's pictures are laid out in their own
  pixels and enlarged with `zoom`; a `--mc-ui-text-*` inside them is divided by the scale, as it has
  grown already.
- **The code** is `--ws-code`, set on the editor's element by `CodeEditor.tsx`.

## Themes

The folders in the repository's `themes/` are bundled at build time; `paper` and `paper-dark` are
AnyDag's files unchanged. `theme/vars.ts` flattens one onto `<html>` the way AnyDag does, as
`--mc-*`: `color.successSoft` is `--mc-color-successSoft`, `ui.space.2` is `--mc-ui-space-2`, and
the theme's own `var(--dag-…)` references are renamed. Components use only these variables.

The choice is `system` (Paper or Paper dark, as the desktop is) or a theme's name. The shell takes it
from `GET /api/settings`; a copy in `localStorage` avoids a flash on the next start. `useTheme()`
gives `choice`, `theme` and `setChoice`, which changes the screen only: saving the setting is the
caller's job.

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
`src/api/mock.ts` is a `fetch` that answers the routes the screens use: tests pass
`createMockApi().fetch` to `createApi`, and `npm run dev:mock` runs the app against it
(`src/api/mockReviews.ts` has the review queue and the code that was never run, with its days
counted from a fixed `TODAY` in tests and from today in the dev server, where the first problem
to review has a draft left half done, which starting it keeps under Not run; `sandbox(level)` builds the machine's sandbox for a test, or for
`?sandbox=` in the URL). It has one bundled set, a Blind 75 of its three problems, and keeps your
sets until the page is reloaded. It hides topics by the server's rule, and an accepted Submit solves
its problem. A build leaves it out.

## Tests

`npm run test` runs two groups, one after the other (`vite.config.ts`): every test file in parallel,
then the `*.timing.test.tsx` files, one at a time. A test that holds a time budget measures the wall
clock, so it goes in such a file: no other test file runs beside it.

A test that holds a time budget follows the judge's rule (`crates/morecode-judge/tests/load/mod.rs`),
in `src/test/budget.ts`: the strict bound when at least one CPU was idle on average while it was
measured (`/proc/stat`), and always under `MORECODE_REQUIRE_TIME_BUDGETS`, which CI sets; a looser one,
still far below what a regression takes, only when none was. It passes if one of three tries is in
budget. `Practice.timing.test.tsx` has a keystroke at 16 ms when a CPU is free and 40 ms when none is
(an i5-8300H with two busy processes per CPU took 20 ms, and a keystroke that draws every row takes
hundreds). The timing group has the same 30 s limit as the others, since a busy machine can take
longer than Vitest's default 5 s to run one.

`waitFor` and `findBy…` wait up to 20 s (`src/test/setup.ts`), as a busy machine can take seconds to
draw a screen. A passing test is no slower for it, so give a wait no shorter limit of its own.
