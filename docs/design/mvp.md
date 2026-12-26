# The MVP redesign: the screens

The design that 0.5.0 builds, screen by screen, with the decisions M1 to M17 of
[`../plan.md`](../plan.md). It is written out from the high-fidelity boards of a friend's design
("MoreCode MVP low-fi wireframes"). That design is private, so everything an issue needs is here.
To see every screen as designed and as built, open [`mvp-mock.html`](mvp-mock.html) in a browser:
the tabs choose a screen, **As designed / As I propose** switches between the design and what we
build (our changes have a dashed blue outline), and **Nothing due** shows the empty states. The
mock's sample data (12 topics, Hash maps, Group Anagrams) is the design's. The app uses the pack's
real topics and problems.

Where this file and the mock disagree, this file wins. Colours below are the design's light values.
In `ui/src` they are theme values (`--mc-*`); no colour literal goes outside the theme files.

## The look (M1)

| Role | Light | Where |
|---|---|---|
| Page | `#FFFFFF` | the main column |
| Chrome | `#F3EEE7` | the sidebar, the workspace's top bar |
| Chrome line | `#E6DFD3` | the sidebar's edge; the current sidebar item |
| Chrome hover | `#EAE4DA` | a sidebar item under the pointer |
| Rule | `#EDEAE4` | between rows and sections |
| Button border | `#E3DED6` | buttons and inputs; hover fill `#F7F5F1` |
| Ink | `#37352F` | body text |
| Heading | `#2F2E2A` | titles, problem names |
| Secondary | `#5F5E5B` | secondary text, sidebar items |
| Muted | `#6B6A66` | labels, dates, counts |
| Action | `#17694A`, hover `#125A3F`, text `#FFFFFF` | the one main button per screen, done dots, streak days |
| Current step | `#8CCBA8` | the review step under way |
| Future step | `#E6E2DB` | the steps still to come |
| Progress | `#2563EB` | progress bars |
| Topic pill | `#E8EFFD` on `#1D4ED8` | |
| Easy | `#E3F3EA` on `#166534` | also Done, Accepted, mastered |
| Medium | `#F7ECDC` on `#92400E` | |
| In progress | `#FFF4E0` on `#92400E` | also the Starred only star when on |
| Not started | `#F1EFEA` on `#5F5E5B` | also the timer pill, a segmented control's track |
| Hard | `#FDE8E8` on `#B42318` | also Reset progress (border `#F3C9C5`) |
| Streak and star | `#F59E0B` | the flame, a starred problem; an unstarred star is `#A8A29A` |
| Callout | `#F7F4EF`, border `#EDE6DB` | Key idea, Stuck?, Pick up, How it works |
| Code block | `#F7F5F1`, border `#EDEAE4` | keyword `#1D4ED8`, function `#166534`, string `#B42318`, comment `#6B6A66` italic, line numbers `#767069` |
| Row hover | `#FAF8F5` | |

These become the Paper theme's values (`themes/paper/theme.json`), with two new keys: `action` (the
green, with its hover and text) and `callout` (fill and border). Paper dark gets values drawn to
match: same roles, same contrast (4.5:1 for text, 3:1 for the action button's edge and the dots).

**Type.** Inter 400 to 700. Body 14px. Labels 12px, weight 600, `letter-spacing: .02em`, Muted.
Page titles 30px, 700, `letter-spacing: -0.015em`, Heading. Section titles 16px, 600. Lesson
headings 20px, 600, and lesson body 15px with line height 1.7. Code stays in Fira Code (D10); the
design's JetBrains Mono is not used. The text-size settings keep scaling all of it.

**Components.**
- Sidebar item: 30px high, padding 0 8px, radius 6, 14px, weight 500, Secondary. Hover Chrome
  hover; current Chrome line, weight 600, Ink.
- Button: 32px high, padding 0 12px, radius 6, 1px Button border, white,
  14px weight 500. The primary button is Action with white text; one per screen, and none in a row.
- Tab (`.tb`): 32px high, padding 0 10px, radius 6, no border, Muted; hover `#F7F5F1`; current
  `#F1EDE6`, Heading, weight 600.
- Pill: padding 1px 7px, radius 4, 12.5px, weight 500.
- Table (a list of rows; C1): no box, a 1px Rule above and between rows, rows 36 to 40px, headers in
  the label style, Row hover. The name is the last thing to shrink. It is never cut: it wraps (a row
  with a second line is about 56px). The form follows the width of the list, not of the window:
  - **From 760px, columns.** As the list narrows they leave in the order its screen says, each
    where the name would have less than about 320px.
  - **Under 760px, two lines** (about 54px): the name, then its facts in Muted 13px, pills as they
    are, 8px apart. The headers are not drawn, and stay for a screen reader. The state dot stays
    at the left, and a due pill and the row's chevron or star at the right, each centred on the row.
  - The widths where a column leaves grow with the text size, and so does the 760px over 125%.
- A row that opens something (C3): the whole row is the link, with no button. A 16px Lucide
  `chevron-right` at its right marks it, in `#A8A29A` (the external border), and in Ink under the
  pointer or with the focus on the link, when the row has the Row hover fill too. The name is the
  link, so a row is one tab stop, and a fold beside it another. What the button said is in the link's
  accessible name: "Caching, quiz, best 5 of 5, take again". Cards & quizzes, Today's due list,
  Review and a lesson's practice; Problems (its star is at the right) and Learn have none at the right.
- Callout: Callout fill and border, radius 8, padding 12px 14px.
- Main column: padding 28px 48px 44px (every page of the sidebar starts 28px from the top, so a
  title does not jump from place to place; C8), content at most 880px wide (760px for a lesson), centred.

**Two indicators.**
- *Review step:* four segments, each 12 by 4, radius 2, 2px apart. Steps done are Action, the
  current one Current step, later ones Future step. Then the step's name in 13px Secondary: Day 1,
  Day 3, Day 7 or Day 30. Its accessible name is "Day 3 review, step 2 of 4".
- *Status dot:* 16px circle. Done: filled Action with a white tick (stroke 4). In progress: a 2px
  Action ring. Not started: a 1.5px `#A8A29A` ring. Topics have no number (B13), so the dot is
  the same on Learn as everywhere else. Its accessible name is the state ("Done", "In progress",
  "Not started").

**Copy rules.** One word for the action everywhere: **Review** (never Re-solve). Today's title is
**Today**, and so is its sidebar item, with its numbers in one line under it, and its main button is **Start review · 6**, as on Review (C12).

## The sidebar (M2, M11, B12, C9)

Replaces the top bar on every screen but the workspace, which keeps its own bar (see Solve). Chrome
fill, a Chrome line on its right, 232 to 248px wide, padding 10px 8px, items 1px apart.

1. The brand: the mark alone, 20px, with no tile (B10): an Ink frame with the code chevrons and the
   Accent dot, as the app icon draws it without its tile; then "MoreCode" (14px, 700). The problem's
   bar shows the same.
2. **Search**, a button styled as an item, with `Ctrl K` in mono at its right. It opens the
   jump box (M11).
3. **Today** (`/today`) and **Review** (`/review`) with the number due on an Action badge (12px, 600,
   white, radius 4, padding 0 6px; no badge at 0), each with its Lucide icon.
4. A 1px Chrome line, then **one row per subject installed** (C9), in the server's order: its icon
   and its name, with no count. Algorithms has Lucide `code`, System design `network`, Data
   engineering `database`, Machine learning `chart-line`, any other subject `book-open`. A row is lit
   while any place or lesson of its subject is open, and one row at most is lit. It opens the
   subject's page (below) at the tab that was open last in it, as it was left, also after a restart;
   the first time, at Learn. On the page itself it does nothing. None goes "one level up" or back to
   a problem (B1).
5. No learning path (B12, which replaces M3): the sidebar names places only, so it needs no order
   of topics. Learn lists them all, and Today's Pick up and Ctrl K reach any one.
6. At the bottom, **Settings**, which opens the Settings page (B6). The quick panel is the problem's
   bar's button only, with the theme, the app text and Hide topics (no Code row: the editor's
   status line and the page set the code size).

Under 900px of window width it folds to a 56px rail of icons with their names as tooltips. It
fits a window 460px high without scrolling, with six subjects, Settings always in view (B12, C9). The window never scrolls
(the e2e resizes every screen).

**The jump box (M11, B9).** Ctrl K from anywhere, or Search: a dialog with one input, the
names matching what is typed (start of a word first), arrows to move, Enter to open, Escape to
close. Lessons come first, under a **Lessons** heading, then the problems under **Problems**; the
arrows move through both as one list. A lesson is a topic with a lesson to read ("Lesson · 9 min");
a part is one of its pages ("Sliding Window · part"); Enter or a click opens the lesson, or the
lesson at that part. The problem left half done (see Problems) comes first among the problems when
it matches. With nothing typed there are problems only, so the first row is the problem to go on
with. Names only: no screens or settings; Problems keeps its own search.

## Today (`/today`; M6, M7, C12)

From the top:
- The date (13px, Muted: "Thursday 17 December"), the title **Today**, and **Start review · 6** at the
  right (primary, a play icon), Review's own button: it goes through what is due in the queue's
  order. No button when nothing is due.
- One line (14px, Secondary), with a Rule under it (B7): the flame and "**6-day streak**. One review
  today keeps it." (or "Solve a problem today to keep it." when nothing is due, or "Start a streak
  today." at 0), "**6** due · about 116 min" (no time when nothing is due), "**23** of 150 solved"
  (in Easy text), and with flashcards "**12** of 50 cards known" (S13). What is in review and what is
  mastered are the counts on Review's tabs, not here.
- **Activity** (M7), with "Best streak: 11 days" (13px, Muted) at the right: the last year as a map, a
  column a week, Monday at the top, the newest at the right. A day is an 11 to 16px square, radius 3,
  3px apart, in five steps from paper200 to Action; today has a 1.5px Action frame. The months are
  over the columns, Mon, Wed and Fri beside the rows, and "Less ▢▢▢▢▢ More" under it (12px, Muted). A
  narrow window drops the oldest weeks.
- **Due for review**, with nothing beside it: how many are due is in the line and on the button, and
  nowhere else (rule 3). A list with no header (B6), each row with a chevron: the row opens the
  review (C3).
  - **A problem:** its title and its Topic (pill) at the right.
  - **A deck:** its name, then "15 cards due" (13px, Muted), and no pill: a blue pill is a topic
    (rule 5).
  - **A group per subject** when two have something due, with Review's labels, order and gap (C2):
    "**Algorithms** · 5 problems", "**System design** · 1 deck". With one subject due there is no
    label, whatever is installed: its count would be the line's again.
  - No column leaves, as the name has room. In two lines the Topic, or "15 cards due", is under the
    name (C1). The step, the difficulty and when it was last solved are on Review.
  - Empty: "Nothing to review today. Solve a new problem and it comes back tomorrow." with a
    **Find a problem** button to `/problems`, an ordinary one: Pick up has the action.
- **Pick up where you left off**: a Callout row with, for a topic that has a drawing
  (`topics/TopicIcon.tsx`), a 36px white tile holding it, and no tile for a topic without one or
  while its topic is hidden (P2: no fallback; the text then starts at the card's padding), the
  current topic (600; B14), "1 of 4 lesson parts read · 2 of 5 problems solved" (no place number,
  B13), a 4px Action bar of that topic's share solved (none for a topic with no problems), and
  **Open lesson** and **Solve <next unsolved problem>**. With a problem left half done (B2) it
  offers that instead: "Continue Sliding Window Maximum" (600), then "Hard · Sliding
  Window · your draft from Tuesday is kept · 12:31 on its clock" (each part left out when there is
  none), no bar, and **Open lesson** (its topic's) beside **Continue**, which opens the problem
  where it was left.
- **Start here** (B11), in its place on a first start, when nothing is read or solved: the same
  card, with "Foundations · 2 min read", and **Read <topic>** (primary) alone. A
  topic with no lesson offers its first problem instead.

**One primary button** (B11): Start review while something is due, else the card's one main button
(Read on a first start, Solve for the topic, Continue for a half-done problem). Pick up's main
button is an ordinary one while Start review is on the page.

Progress by topic is cut (B6): every topic's progress is on Learn.

The area cards go.

## Review (`/review`; M4)

- Title **Review**, and **Start review · 4** (primary) at the right; none when nothing is due.
- **How it works ›**, a button under the title (13px, 600, Ink). Open: "Solve each problem again
  without looking at your old code. Pass and it moves to the next step. Miss and it starts again
  from day 1. Your old code stays hidden until you submit." (14px, Secondary, at most 640px), then
  a Callout row: "Solved → Day 1 → Day 3 → Day 7 → Day 30 → Mastered", each a white pill with a
  Chrome line border, Mastered in Easy colours. It is open until a first review is done, and folded
  after (B6); the reader can open or fold it at any time.
- Tabs **Due today 6**, **Upcoming 9**, **Mastered 6** (the count in Muted).
- **Due today is a group per subject** (C2), in the sidebar's order of subjects, 28px apart. Each has
  a label in the style of Learn's (12px, 600, Muted), with its count in regular weight: "**Algorithms**
  · 5 problems", "**System design** · 1 deck". A subject with nothing due has no group, and with one
  subject installed there is no label. Each group has columns that fit its rows, then the chevron:
  the row opens the review (C3).
  - **Problems:** Problem, Topic (pill), Difficulty (pill), Step, Last solved. The columns leave in
    this order (C1): Last solved, then Difficulty. In two lines the Topic, the Difficulty and the
    step are under the name.
  - **Decks:** Deck, Due ("15 cards"), Known (Learn's 60px bar, then "12 of 50"), Last studied. In two
    lines, which have no headers, the facts say it: "15 cards due", the bar, "12 of 50 known".
  - **The step's tooltip** says what passing gives: "Pass and it comes back in 3 days" (7, 30), or
    "Pass and it is mastered". It is under the step, Ink with the card's
    colour for its text, radius 6, while the pointer is on the step or the keyboard's focus is on the
    row; Escape hides it.
  - No pill names a subject: a blue pill is a topic (rule 5). Start review and the badge count rows
    (S12), in the queue's own order, so the first to review may be in the second group.
- Upcoming and Mastered hold problems only, so they have no groups. Their rows
  open their problem, with the same chevron. Upcoming: Problem, Topic,
  Difficulty, Step, Comes back ("Tomorrow", "Saturday", "2 January"). Mastered: Problem, Topic, Difficulty, Mastered on.
  Only Difficulty leaves there, and in two lines every fact is under the name.
  The empty Due today is Today's empty state.

Coming up is cut (B6): Upcoming has the same days.

The Progress tab goes; its review queue was the old place for this.

## A subject's page (C9)

- Title: the subject, **Algorithms** or **System design**, the only title on the page. Nothing is
  written over it.
- Under it, 16px below, its places as tabs in Review's style, each a link to the place's own address,
  with its count: **Learn** and **Problems** ("152") for Algorithms; **Learn** and **Cards &
  quizzes** ("15 due", and nothing when none is) for System design and every other subject.
- Under the tabs, 16px below, the screen of the place that is open, with no title of its own:
  Problems, Learn, and Cards & quizzes, as written below. The title and the tabs stay where they are
  from one tab to the other.
- By the keyboard the tabs are one stop, as Review's are; the arrows, Home and End open another.
- A lesson is not on this page: it has its own title, and its breadcrumb goes back to the subject's
  Learn tab.

## Problems (`/problems`; M5, M12, stars)

- Algorithms' second tab (C9). Its first line is its count, in Secondary (C8). It is the one place
  that says how many are solved, and how many the filters keep (B6): "152 problems · 48 solved", "75 of 152 problems · 30
  solved" with a set or another filter, "12 starred · 9 solved" with Starred only. Solved counts the
  picked set's problems, or all of them. The list has no count under it.
- One row of filters down to 1000px of window with the sidebar open, a Rule under it (C8). Each
  control is 32px high, 10px apart: a search input (icon inside, "Search by name") that takes the
  room left, 150px at least; four selects (128, 96, 96 and 104px) that name themselves, with no
  label outside: **Set** (Blind 75, NeetCode 150), **Topic**, **Difficulty** (Easy, Medium, Hard) and **Status**
  (Solved, Not solved); and **Starred only**, a 32px star that toggles, with its name as its tooltip.
  A select's empty choice reads its name, and a chosen value takes its place; a screen reader gets
  the name either way. The star is an outline, and filled in amber on the In progress fill when on.
  The filters stay in the address, as now.
- The table: a solved dot, Problem (a link to the workspace), Topic, Difficulty, and a 32px star
  button that stars and unstars (amber when starred). By topic, easiest topics first, in one list that
  scrolls inside its pane; no pages. The columns have fixed widths, and Topic, as the list is by
  topic, is the one that leaves, only at a text size over 100% (C1). In columns a Topic that does not
  fit is cut and its tooltip has the rest; in two lines every topic is under the name, with the
  Difficulty, and the star stays at the right.
- **The problem left half done** (B2), the last one opened while it is not solved: its row is tinted
  Chrome (`#F3EEE7`), with an **Open** pill after the title (Action fill, white text, 12.5px, 600,
  radius 4, padding 1px 7px), which goes on to the next line with a title that wraps. Once it is
  solved the mark goes, as Continue on Today and its place in
  Ctrl K do.
- Empty with Starred only: "No starred problems yet. Star a problem to find it here later." Empty
  otherwise: "No problems match these filters." with a **Clear filters** button.

The List | Roadmap switch, the Roadmap graph and the own-lists menu go.

## Learn (`/learn`; M9, M10, C6)

- A subject's first tab (C9), with no title of its own. "20 topics, easiest first. Start with any one: read its lesson, then solve
  its problems." (B13), and a 240px Action bar with "3 of 20 topics done".
- The seven groups, each a label-style heading and a list: Foundations, Core patterns, Data
  structures, Search and graphs, Ranges and choices, Dynamic programming, Extras. A row (40px, to the
  lesson): the 16px status dot, with no number (B13), the name (500), "8 min read" (96px, Muted) and a
  60px Progress bar with "2 of 5 solved" (170px). The current topic (B14) has Row hover fill, its name
  in 600 and a **Continue** pill after it, the same as the half-done problem's Open pill on Problems
  (Action fill, white text, 12.5px, 600, radius 4, padding 1px 7px). The row has no status chip
  (B6): the dot and the bar say the state, once.
- **A topic folds open into its parts** (C6) when two or more of them have cards or a quiz of their
  own, as a deck does (P5). Algorithms' topics have neither, so its Learn is as above. A 14px chevron
  comes before the topic's name (a button of its own; the rest of the row still opens the lesson)
  and "11 parts" (13px, Muted) after it. Open, each part is a row under it, to the part's page: the
  dot (done when read, empty when not), its name (400) indented 26px, "6 min read", and the 60px
  Progress bar with "4 of 5 known", or "5 cards" when none was studied; nothing for a part with no
  cards. **Continue**, with the fill and the 600 name, is on the current topic's next unread part
  while the topic is open, and on the topic's row when it is folded or every part is read. The
  current topic is open until a topic is opened or folded; from then on what is open is kept across
  restarts.
- **The words follow** (C6): where topics fold open the line is "4 topics in 14 parts, easiest first.
  Start with any one: read a part, then study its cards." and the counter "**6** of 11 parts read".
  One topic is "1 topic in 11 parts. Read a part, then study its cards." A group that holds one topic
  of its own name has no label.

## A lesson (`/learn/:topic`; M8)

At most 760px wide.
- No icon over the title (P2): the breadcrumb (13px, Muted), then the title (32px, 700), and the
  facts in **one line** under it (14px, Muted). They name what is open and say its own facts (C5):
  - **On the overview**, the first page of a lesson, they are the topic's: breadcrumb "Algorithms /
    Hash maps" (Algorithms a link, to its Learn tab, C9), title "Hash maps", facts "Core patterns · 9 min read · builds on Two
    Pointers · 1 of 6 solved" (no place number, B13), the topic before it a link and the count in
    Easy text. What a topic has not (a group, a topic before it) is left out of the line, and so is
    a group that has the topic's own name (Foundations in Foundations).
  - **On any other part** they are the part's: breadcrumb "Algorithms / Sliding Window", both links, the
    topic's to the lesson's overview; title "Fixed window"; facts "Part 2 of 4 · 3 min read". In
    System design the part's own cards follow, "Part 6 of 11 · 6 min read · 0 of 5 cards known", the
    count in Easy text; a part with no cards leaves them out, as every part in Algorithms does. No
    group, and nothing of the topic's totals.
  - **A problem's Lesson tab** has the same title and facts, over the folded parts. On a part, the
    topic is a line of its own over the title (13px, Muted, underlined), which goes back to the
    overview in the tab.
- **Parts** (M8, S14): when the topic has pattern pages, Overview (the topic page) then each
  pattern page in its `order`, each at its own address (`/learn/:topic/:part`). They are a contents
  list beside the text, not a row under the title: "In this lesson" (12px, 600, Muted), then one
  line per part (14px, Secondary) on a 1px Chrome line at the left, a tick in Action before each
  part read, the open part in Ink, 600, with a 2px Action line at the left; under the list "2 of 4
  read" (12px, Muted). The list is 192px wide, 40px right of the text, and stays in view while the
  page scrolls; the lesson column and the list are centred together. The list is beside the text from
  1000px of window. Narrower, and in a problem's Lesson tab, the same list is folded to one line
  under the facts (P1): a rounded box on the callout fill and a 1px Chrome line, one button across
  the column with "In this lesson" (13px, 600, Muted), the open part numbered and in 600 ("2.
  Networking"), "1 of 11 read" (13px, Muted) at the right, and a chevron (down folded, up open).
  Pressing the line opens the list under it: every part numbered, in two columns (one column when
  the box is under about 480px, as beside a problem), the open part in Ink, 600, with a 2px Action
  line at the left, a tick after each part read. It is folded again on the part picked, and Escape
  folds it. No lesson has a row of tabs.
- The page's Markdown, with the wiki's visuals where they are now. A paragraph that starts
  "**Key idea.**" is shown as a Callout with an amber lightbulb.
- **A part ends with the way on** (B5):
  - Every part that has cards or a quiz ends with **Practice this part** (P5): the part's own
    flashcards ("Flashcards: Networking", "5 cards · new", or "3 of 5 known", or "· 1 due") and,
    when a quiz's questions all link to the part, its quiz ("Quiz: Networking", "best 7 of 10" or
    "not taken"), each a row with a chevron that opens the part's session or the quiz (C3) and
    leads back to the part.
  - A part that is not the last ends with **← <previous part>** at the left (none on the first) and
    a primary **Next: <part> →** at the right, which opens that part at its top. It has no Practice
    list and no Read.
  - The last part of an algorithms lesson ends with **Practice this topic**, with "2 of 5 solved":
    rows of a solved dot, the name, its Difficulty and the chevron, each to the workspace. The last
    part of a system design lesson ends with **Practice this part**, then **The whole topic** in two
    rows (C11; "System design" below). Under either, **← <previous part>** at the left;
    at the right **Read** (marks the whole lesson read, and shows a tick once read; #375's mark),
    **Next topic: <topic> →** (none after the last topic) and **Solve <next unsolved problem>**
    (primary). **Read** is offered here only.

`/wiki/:slug` redirects to the lesson or part that shows that page. Big-O and Python for interviews
are lessons in Foundations.

## Solve (`/problems/:slug`)

The workspace keeps everything it does today (ruff, find and replace, resizable panes, the diff,
the timer). What changes:
- The top bar: Chrome fill, 48px, a Chrome line under it. At the left the mark alone, a link to
  Today (B10, C10: "MoreCode" is its accessible name and is not written), then the problem's one back,
  named after where it was opened from: "‹ Fixed window · lesson" (the part of the lesson it came
  from), "‹ Review", or "‹ Problems" (the list with its filters, also for a problem opened from
  nowhere), then "/", the name (600), its Difficulty and Topic pills, and the star (amber
  when starred). At the right the timer in a mono pill (Not started colours; after an accepted
  Submit, Easy colours with a tick and the time it took; it starts on the first change to the code,
  and its time is then in the accent colour while it runs), **Reset** (its icon alone, a 32px button; it
  asks before it resets), **Run** (an outlined play icon and its word), **Submit** (primary, its word),
  and **Settings** (its icon alone). The two icons have their names as tooltips and accessible names.
- The name has all the room the rest leaves: at 1280px "Longest Substring Without Repeating
  Characters" is whole, with the timer running too. In a narrower window the name is what gives way,
  and the bar stays on one line down to 800px; the Question tab's heading has the name whole. A card
  session and a quiz have the same mark and Settings icon.
- The left pane's tabs: **Question**, **Hints**, **Lesson** (the topic's lesson), **Submissions**.
- Under the statement, a Callout: "Stuck? Reread **Hash maps: When to reach for it**". It opens
  the Lesson tab at that part, beside the code, and the problem is not left. The Question tab has
  no list of related reading.
- Under the bar, a row only where what the problem was opened from has an order: the arrows and
  "3 of 6" of a set or the review queue. A lesson part has none, and no row.
- Under the editor, a status line (12.5px, Muted): "Python 3 · Line 7, column 41 · Spaces: 4" and
  "Saved" at the right.
- The bottom pane's tabs **Test cases** and **Result**. Test cases: Case 1, Case 2… as tabs, a dashed
  **+ Add case**, the inputs, and "Run checks these 3 cases. Submit checks all 42."

## After a submit (M13)

The Result tab opens:
- **Accepted** (17px, 700, Easy text) and "42 of 42 cases passed · solved in 18:04". Not accepted:
  the verdict in Hard text and the failing case, as now.
- The comparison with the reference (D7), as now: CPU time as a multiple of the reference's and the
  memory beside it.
- A row with a Chrome line border and a blue review icon: "Comes back for review **tomorrow**,
  Friday 18 December. Then on day 3, 7 and 30." and a select: Tomorrow, In 3 days, Don't review.
- "**Hash maps** 3 of 5 solved" and "**Streak** 7 days, up from 6".
- **Next: <next unsolved problem of the topic>** (primary) and the bar's back again, "‹ Back to
  Fixed window", "‹ Back to Review" or "‹ Back to Problems", not Back to Today.

No Copy streak card.

## Settings (`/settings`; M14, M15)

A page, no longer a dialog. Sections, each a label-style heading over rows (52px, a Rule between):
title and a 13px Muted line at the left, the control at the right.
- **Appearance**: **Theme**, a segmented System | Paper | Paper dark, as the quick panel names them
  (B7; a Not started track, the selected part white with a small shadow); **Editor font size**, a
  select of 12, 13, 14 and 16 px; **Hide topics until solved**, a switch ("A problem you have not
  solved says nothing of its topic.", B11).
- **Your progress**: **Export progress** ("Save everything to a file: solutions, drafts, stars,
  reviews and settings. Use it to move to another computer.", **Export…**); **Import progress**
  ("Load a file you exported. This replaces your current progress.", **Import…**); **Reset all
  progress** ("Clears every solution, streak and review. A backup is taken first.", a **Reset
  progress** button in Hard text with its border, and a confirmation where the word RESET is typed).
- **Updates** (D13): **Look for updates**, a switch, "Asks GitHub for a newer version. Off,
  MoreCode never goes online." The channel goes under it when on. An update itself is one round
  32px button at the foot of the sidebar, at the right of Settings (P6).
- **Advanced**, folded: the agents (MCP) set-up, this machine, open where you left off, **Start the
  timer when I type** (on; "The first change to the code starts it. The play button still starts it,
  and a timer you paused stays paused."), the other text sizes.
- **About**: "MoreCode 0.5.0" and "Progress is saved on this computer only. Nothing is sent anywhere."

## System design (S1 to S16)

What 0.7.0 adds, as the plan's mock-ups show it (https://claude.ai/artifact/BQjA1HZsePWbvpGci9cNDz).
Everything else is as written above. Sample names (Caching, Requirements and estimates) are the
mock's; the app shows the pack's.

**The sidebar and the page (C9, which replaces S1, S3 and S4).** System design has its row in the
sidebar and its page, like every subject ("The sidebar" and "A subject's page" above): the title
**System design**, then the tabs **Learn** and **Cards & quizzes**. The row shows only when a pack of
the subject is installed (S2). No label is over a title, and nothing in the sidebar folds.

System design's Learn is Learn's screen (S5): groups, plain dots,
Continue, and "6 of 14 known" with its 60px bar where Algorithms has "2 of 6 solved". Its topics
fold open into their parts, and the line and the counter over them count parts (C6; "Learn"
above): "1 topic in 11 parts. Read a part, then study its cards." and "6 of 11 parts read". A lesson is the lesson
screen: on its overview the breadcrumb "System design / Caching" and the facts "Building blocks ·
12 min read · builds on Requirements and estimates · 6 of 14 cards known"; on a part, the part's
title and facts, its cards included (C5); the parts as above (S14). Every part ends with
**Practice this part** (P5): the part's flashcards and, when one is its, its quiz. Its last part
then has **The whole topic** (C11), with no count beside the heading, in two rows: **Flashcards**
("50 cards · 15 due", or "50 cards" with none due) and **Quizzes** ("2 of 10
passed"), whose dot is empty with none passed, half with some and done with all. Both open Cards &
quizzes at the topic, open and in view (C4), and no quiz is listed there, as each part has offered
its own. A topic with no quiz has the flashcards row only. Its primary button is **Study 3 cards**
(or **Study cards** when none is due).

**Cards & quizzes (`/cards`; S9, C4).** The page's second tab. The line "**12** of 50 cards known ·
**2** of 10 quizzes passed", and at its right **Study the 15 due** (the one primary button; none when
nothing is due). Then one list, with no tabs of its own: a row per topic, in the path's
order, which folds open into its lesson parts (P5). Its columns are the state dot, **Topic and
part**, **Cards known**, **Quiz**, the due pill and the chevron.

- *A topic:* the dot of its cards, the fold's chevron, the name, "10 parts" in Muted 13px, Learn's
  60px bar with "12 of 50", "2 of 10 passed" and "15 due".
- *A part*, indented under it, in the lesson's order: the dot of its cards, its name, the bar and "4 of
  5" ("5 cards" in Muted, with no bar, while none was studied), its quiz, and its due pill. The quiz is
  a filled tick and the best score ("5 of 5") when passed, an empty ring and the best score when taken
  and not passed, an empty ring alone when not taken, and nothing when the part has none. Its state is
  the mark's tooltip ("Passed", "Not passed yet", "Not taken").
- *What opens:* the row is the link to its cards (C3): the due ones, or all of them when none is due.
  The Quiz cell is a second link, to the quiz, and its own tab stop: under the pointer it has a
  Paper 200 fill of its own in the row's. Its accessible name is "Quiz: Caching, best 5 of 5". A part
  with a quiz and no cards opens its quiz from the row, has no dot (its state is the quiz's, which is
  said once) and no second link.
- A quiz that belongs to no part has a row of its own under its topic, after the parts. A topic with
  fewer than two parts is one row with no fold and the same columns, its quiz in the Quiz cell; with
  several quizzes it folds into them ("2 quizzes").
- Topics are not under Learn's groups here: a topic's row is its own heading. Which topics are open is
  kept across restarts. A link can open the list at a topic: its row is open, and in view.
- No column leaves as the list narrows (C1): the name keeps its 320px down to the two-line form. In
  two lines the words the headers had come back: "▬ 4 of 5 known · Quiz ✓ 5 of 5", and for a topic "▬
  12 of 50 known · 2 of 10 quizzes passed".

**A card session (S7, S10, C7).** Full screen, the problem's bar: the mark, "‹ Caching · lesson" (or
"‹ Review", "‹ Cards & quizzes"), "/ Flashcards", and at the right, where Run and Submit are, the
score, "1 right so far" (13px, Muted), then the Settings icon. The score shows from the first
answer, right or wrong. There are no pills: the back says where the session came from. On the Page
colour, white in Paper, at most 640px wide: a 4px Action bar with "4 of 14", the one place that says
the count, then the card (Callout fill and border, radius 10, padding 28px 32px): its part
(12px, 600, Muted), the question (20px, 600, Ink) and **Show answer** (Space). Shown, the answer
sits under a Rule (16px, Secondary) and two buttons fill the width: **✕ I got it wrong** ("again
before you finish") and **✓ I got it right** (primary, "back in 3 days"), keys 1 and 2. Each key is
shown once, in a small box after the words of the button it presses; no line of hints is kept under
the card. The end of the session says how many were right and offers the way back.

**A quiz (S8, S10, C7).** The same bar, score and page: "/ Quiz: Choosing a cache", "2 right so far",
and "3 of 10" at the end of the progress bar. The card starts with the question (20px, 600), with no
"Question 3" over it, then four options as rows (radius 8, a lettered circle A to D);
**Check** (Enter) marks the right one in Action and a wrong pick in Hard, then shows "**Right.**"
or "**Not quite.**" and why, with a link to the lesson part, and **Next question** (Enter). The last
question gives the score, "passed" at 8 of 10, and the best score.

**Today and Review (S11, S12, S13).** A deck with due cards is a row of the due list on both: its
topic's name, and on Today "3 cards due" after it (C12); the row opens its card session at the
due cards (C3). It is in System design's group, on Review with columns of its own (C2).
The badge, Start review and Today's "N due" count rows. Pick up shows a card per subject with
something half done, the second under the first (8px apart); System design's says "Continue
Caching", "System design · 1 of 4 lesson parts read · 6 of 14 cards known", with **Open lesson**
and **Study 3 cards**. The line of numbers adds "**32** of 160 cards known".

**Ctrl K (S15).** System design's topics, parts and decks are found too, each row with its subject
("Caching · System design · lesson").

## Rules for every screen (C1 to C12)

The consistency round of 0.9.0 (`../plan.md`, C1 to C12) found that its twelve faults came from
eight rules that were missing or not kept. They hold for every screen above and decide a new one,
such as a data engineering or machine learning screen, before it is drawn. Each issue of the round
rewrites its screen's section above as it lands; until then, where a section and a rule disagree,
the rule and the plan's decision win. The round's pictures, the app as it is beside the app with
each change, are at https://claude.ai/artifact/4bfwKCBBTUURJgv7ZDASzD and on the branch
`assets/consistency-0.9`.

1. **The name is the last thing to shrink.** In a list, columns leave in a set order before the
   name loses a character, and a name that still does not fit wraps. Under 760px of list width a
   row is two lines: the name, then its facts in Muted 13px, and no column headers (C1).
2. **One row anatomy.** A row is made of these, in this order: the state dot, the name, a Muted
   suffix for a count ("11 parts", "15 cards due"), facts, a progress bar, a due pill, a chevron.
   A screen uses the parts it needs and adds none (C2, C3, C4, C11).
3. **A fact appears once per screen.** A count that is in the main button is not also in the line
   under the title, in a heading and in the rows. A column that says the same on every row is not a
   column: it is one label over the rows. Topic and Group never sit side by side (C3, C4, C7, C12).
4. **Remove, then an icon, then words.** What can leave the screen with nothing lost is removed.
   What is needed is an icon, with its name as a tooltip, when an icon says it. It is words, or an
   icon with words, only when the icon alone would not be understood (C7, C8, C10).
5. **Green is for one button and for what is due.** One primary button per screen, and none in a
   row. A green pill always means due. A blue pill always means a topic, never a subject or a
   group (C2, C3).
6. **A title names what is open.** The part being read, not the topic that holds it. The totals
   beside a title belong to the same thing (C5).
7. **A container that repeats its only child is not drawn.** A group named like its one topic, a
   tab that holds one deck, a counter of one (C5, C6).
8. **A list of big things folds open.** What is made of parts shows them as a deck does: a chevron,
   an indent, "11 parts" (C4, C6, C9).
