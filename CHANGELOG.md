# Changelog

Generated from the commit subjects by `scripts/release.py` (see `docs/RELEASING.md`).

## 0.10.0

### Features

- **catalog:** Data engineering as a third subject, in packs, the API, the CLI and MCP (#681)
- **content:** the Caching lesson in pictures (#535)
- **content:** the Sharding lesson in pictures (#553)
- **content:** the CAP theorem lesson in pictures (#554)
- **content:** the Foundations overview in pictures (#555)
- **content:** the API design lesson in pictures (#550)
- **content:** the back-of-the-envelope lesson in pictures (#556)
- **content:** the Networking lesson in pictures (#549)
- **content:** the Database indexing lesson in pictures (#552)
- **content:** the Data modeling lesson in pictures (#551)
- **content:** the interview guide in pictures (#557)
- **content:** consistent hashing in pictures, on a ring that keys walk around (#558)
- **content:** the Sliding window lessons in pictures (#559)
- **content:** the Arrays & Hashing lessons in pictures (#582)
- **content:** Big-O in pictures, with the growth curves (#581)
- **content:** the Tries lessons in pictures (#588)
- **content:** the Stack lessons in pictures (#584)
- **content:** the Binary Search lessons in pictures (#585)
- **content:** the Trees lessons in pictures (#587)
- **content:** the Two Pointers lessons in pictures (#583)
- **content:** the Linked List lessons in pictures (#586)
- **content:** the Graphs lessons in pictures (#591)
- **content:** the 1-D Dynamic Programming lessons in pictures (#593)
- **content:** the Advanced Graphs lessons in pictures (#592)
- **content:** the Heap / Priority Queue lessons in pictures (#589)
- **content:** the Backtracking lessons in pictures (#590)
- **content:** the Intervals lessons in pictures (#596)
- **content:** the Bit Manipulation lessons in pictures (#598)
- **content:** the Greedy lessons in pictures (#595)
- **content:** the Math & Geometry lessons in pictures (#597)
- **content:** the 2-D Dynamic Programming lessons in pictures (#594)
- **content:** case studies for System design, starting with a URL shortener (#601)
- **content:** three more case studies: file storage, local delivery, rate limiter (#602)
- **content:** three more case studies: ride hailing, web crawler, ad click counter (#610)
- **content:** three more case studies: key-value store, ticket booking, hotel reservation (#613)
- **content:** two more case studies: top K videos, post search (#616)
- **content:** two more case studies: online judge, gaming leaderboard (#617)
- **content:** three more case studies: news feed, dating app, chat (#611)
- **content:** two more case studies: live comments and video (#619)
- **content:** the Data engineering pack, with its first lesson (#683)
- **content:** Pipelines, starting with extraction and change data capture (#684)
- **content:** Data modeling, starting with the star schema, facts and dimensions (#685)
- **content:** Streaming, starting with Kafka, event time and windows (#686)
- **content:** the role, OLTP vs OLAP, and ETL vs ELT lessons (#687)
- **content:** Pipelines: loading, transforming, idempotency and backfills (#688)
- **content:** Batch processing, starting with Spark, partitions and shuffles (#689)
- **content:** Data engineering case studies, starting with retail sales and inventory (#690)
- **content:** Quality and operations, starting with quality checks and monitoring (#694)
- **content:** slowly changing and conformed dimensions, and late-arriving data (#691)
- **content:** delivery guarantees, state and stream joins, Lambda vs Kappa (#696)
- **content:** Data engineering foundations: file formats, and warehouse, lake and lakehouse (#698)
- **content:** Pipelines: orchestration, schema changes and data contracts (#699)
- **content:** two more data case studies: an orders pipeline with CDC, and bank balances (#702)
- **content:** Batch processing: joins at scale, data skew, file layout and tuning (#703)
- **content:** Quality and operations: catalog and lineage, failure and recovery (#704)
- **content:** two more data case studies: clickstream analytics, and a real-time dashboard (#705)
- **content:** two more data case studies: customer 360, and a feature store (#706)
- **content:** Quality and operations: privacy and access, and cost (#707)
- **content:** Data engineering read as a whole: links, terms and the README (#708)
- **progress:** cards and quizzes count as activity (#627)
- **ui:** algorithm pictures follow the primary colour, with a tick on what is finished (#548)
- **ui:** Today shows the last year as an activity map (#626)
- **ui:** the screens outside a subject's page know every subject (#682)

### Fixes

- **content:** say which numbers of the post search design are assumptions (#621)
- **content:** restore the corrections that the merge queue left out of #689 and #690 (#693)
- **ui:** fit three columns of a drawing side by side (#580)
- **ui:** the update is one button, whose popover is whole and closes (#625)
- **ui:** the step's tooltip hears a focus that comes as its row is drawn (#697)

## 0.9.2

### Fixes

- use the new GitHub address, timscave/morecode (#531)

## 0.9.1

### Fixes

- **desktop:** find updates after the repository's address changes (#526)

## 0.9.0

### Features

- **ui:** on Learn, a topic with parts to study folds open into them (C6) (#508)
- **ui:** the problem's bar shows the mark alone, with Reset and Settings as icons (C10) (#509)
- **ui:** a list's count beside its title, and filters that name themselves on one row (C8) (#511)
- **ui:** a lesson part titled with the part, with its own facts (C5) (#510)
- **ui:** in a list the name is the last thing to shrink, and a narrow row is two lines (C1) (#513)
- **ui:** a card session and a quiz count once, on a white page with a quiet bar (C7) (#514)
- **ui:** a row is its own link, with a chevron and no button (C3) (#515)
- **ui:** Review's due list in a group per subject, each with columns that fit (C2) (#516)
- **ui:** Cards & quizzes as one list, a part's cards and its quiz on one row (C4) (#517)
- **ui:** Today says what is due once (C12) (#518)
- **ui:** a lesson's last part ends with the whole topic in two rows (C11) (#519)
- **ui:** one sidebar row per subject, and a subject's places as tabs on its page (C9) (#522)

## 0.8.0

### Features

- **catalog:** subjects in packs, and a sample system design pack for debug builds (S2, S16) (#464)
- **content:** the system design pack, with its Foundations lesson (S16) (#473)
- **desktop:** an update card in the sidebar: download on a click, progress, and the release notes (P6) (#491)
- **progress:** the current topic is the one worked on last, with Continue on Learn (#450)
- **progress:** quizzes and their best score (S8) (#465)
- **progress:** flashcards, their days and the topic states (S6, S7) (#467)
- **progress:** Study the N due is one session over every due card of the section (S9) (#472)
- **progress:** study one part of a deck, and practice at the end of every lesson part (P5) (#490)
- **ui:** the timer starts on the first change to the code (#437)
- **ui:** one back on a problem, named after where it came from, and Stuck opens the Lesson tab (#438)
- **ui:** a lesson part ends with its next part, and the lesson's facts fit on one line (#439)
- **ui:** Problems always opens the list, and the half-done problem is found on the list, in Ctrl K and on Today (#440)
- **ui:** Ctrl K finds lessons and their parts (#441)
- **ui:** Learn and Problems say each state once (#442)
- **ui:** Today and Review show only what they alone have (#444)
- **ui:** the logo without its tile, Today in the sidebar, and Settings in one place (#445)
- **ui:** topics have no numbers, and keep their order as a suggestion (B13) (#451)
- **ui:** the sidebar has no learning path (#452)
- **ui:** a lesson's parts as contents beside the text (S14) (#463)
- **ui:** a sidebar section per subject, and System design's Learn (S1, S3, S4, S5) (#466)
- **ui:** Cards & quizzes, and a lesson's Practice section (S9) (#468)
- **ui:** Today, Review and Ctrl K with both subjects (S11, S12, S13, S15) (#470)
- **ui:** the card session and the quiz, full screen (S7, S8, S10) (#471)
- **ui:** a lesson's parts as folded contents in a narrow window and beside a problem (P1) (#486)
- **ui:** a choice of five primary colours in Settings (P7) (#489)

### Fixes

- **ui:** the card session's score is in its bar, apart from the keys (#476)
- **ui:** the done dot's tick centred and sharp at every text size (P4) (#488)
- **ui:** each key shown once, on the button it presses, in the card session and the quiz (P3) (#485)
- **ui:** no icon over a lesson's title, and no logo-like fallback anywhere (P2) (#487)

## 0.5.0

### Breaking changes

- **cli-mcp:** remove the roadmap routes, `morecode roadmap` and the MCP tools `list_roadmaps` and `get_roadmap`, as the learning path replaces them (#420)

### Features

- **catalog:** subjects in packs, and one Learn tab in place of Wiki and Roadmap (#360)
- **catalog:** count Practice's roadmap within the chosen set, in the app, the CLI and MCP (#386)
- **catalog:** the learning path: the pack's topics in seven groups, in order, from a route, the CLI and MCP (#405)
- **cli-mcp:** Settings › Agents, mcp setup and the last use by an agent (#354)
- **core:** back up and restore all your data, from the API, the CLI and MCP (#353)
- **core:** today's steps for each area: reviews, the problem to continue, the next topic (#374)
- **core:** a read mark on each wiki lesson, in the app, the CLI and MCP (#375)
- **core:** activity per day and the streak: solves, reviews and lessons read (#376)
- **core:** reset all progress, with a backup taken first (#403)
- **progress:** show the review queue in the app (#347)
- **progress:** reviews come back on day 1, 3, 7 and 30, then the problem is mastered (#404)
- **ui:** settings in sections, with a quick panel (#359)
- **ui:** open where you left off: places kept after a restart, with a switch in Settings (#369)
- **ui:** Home, the screen the app opens on: 16 weeks with the streak, a card per area (#372) (#377)
- **ui:** one Practice tab with a List | Roadmap switch (#385)
- **ui:** pressing Practice goes one level up, and the open problem stays in reach (#387)
- **ui:** the redesign's look, the sidebar and the new addresses (#407)
- **ui:** the Review screen (#408)
- **ui:** Problems as designed, with the Set filter, Starred only and path order (#409)
- **ui:** Learn and the lesson (#412)
- **ui:** a jump box on Ctrl K and Search problems (#414)
- **ui:** the solve workspace's bar and the result panel (#411)
- **ui:** the settings page: your progress with export and import, updates, advanced (#410)
- **ui:** Today, the compact Home (#415)
- **ui:** Paper dark's Medium fill apart from In progress, and the panel beside a problem headed Reading (#423)
- **workspace:** a problem says where it came from, with the set row for the roadmap and the other ways in (#368)

### Fixes

- **ci:** pull the package tests' Ubuntu 24.04 from Docker's public mirror (#381)
- **ui:** Back and Forward in the desktop app, with Alt+Left, Alt+Right and the mouse buttons (#367)
- **ui:** the Problems tab keeps the open problem and the Roadmap tab its topic (#366)
- **ui:** keep a problem opened from the whole list after a restart (#379)
- **ui:** Review follows Hide topics from the quick settings (#418)
- **ui:** close the quick panel on Escape wherever the focus is (#417)

### Reverts

- **catalog:** keep subjects in packs and the Learn tab out of the next release (#361)

## 0.4.0

### Features

- **catalog:** hide topics until a problem is solved, and pick one at random (#337)
- **content:** every wiki page has its example as code, with its result (#308)
- **core:** pick the run limits from the machine, and remove calibration (#303)
- **judge:** compare a Submit with the reference solution (#302)
- **progress:** count solves by week and topic (#334)
- **progress:** bring solved problems back for review (#333)
- **progress:** add the Progress screen (#340)
- **ui:** zoom in the code editor, and a text size for the app (#298)
- **ui:** open Settings over the app, and come back to the open problem (#339)
- **workspace:** resize the problem, the editor, the console and the wiki (#312)
- **workspace:** find, replace and go to line in the editor (#318)
- **workspace:** autocomplete names, builtins and standard modules (#324)
- **workspace:** put the code of an old submission back (#332)
- **workspace:** go through a problem set with arrows (#338)

### Fixes

- **desktop:** link the release page when an update cannot get permission (#313)
- **judge:** look for a stop as the run is released, and test one during start-up (#316)
- **judge:** stop a run whenever the stop comes, with bubblewrap alone (#323)
- **judge:** end a bubblewrap-alone run whose server dies as it starts (#342)
- **ui:** keep the window from scrolling beside the wiki and the settings (#307)
- **ui:** show the editor's selection, and give it VS Code's keys (#311)
- **ui:** hold the Problems keystroke budget to the machine's load (#341)

## 0.3.0

### Features

- **catalog:** keep the order of a problem's topics, the first being its main one (#266)
- **catalog:** order the wiki's pages under their topics, starting with an overview (#272)
- **content:** add the other topics of the bundled problems (#271)
- **content:** wiki pages for sliding window, trees and 1-D DP (#280)
- **content:** links that change from step to step in wiki visuals (#282)
- **content:** wiki pages for 2-D DP, greedy, intervals, math and bits (#286)
- **content:** wiki pages for tries, heaps, backtracking and graphs (#287)
- **content:** wiki pages for arrays, pointers, stacks, searches and lists (#289)
- **progress:** keep how long each accepted submission took (#268)
- **ui:** open a problem under Problems and remove the Workspace tab (#267)
- **ui:** an icon for every topic (#269)
- **ui:** show a problem's solve times (#273)
- **ui:** step-through animations and drawings in a wiki page (#275)
- **ui:** read the wiki beside the problem (#276)
- **ui:** a solve timer you start, pause and reset (#277)

### Fixes

- **content:** make the XOR animation fit the wiki panel (#290)
- **docker:** give the image's UI stage the mock visuals its type check reads (#293)
- **judge:** keep the fastest calibration runs and say when the machine was busy (#157)
- **judge:** keep the cgroup keeper's run whole without bubblewrap (#115)
- **ui:** keep an animation's buttons under its picture (#283)
- **ui:** keep a problem's difficulty on one line in the wiki's list (#291)

## 0.2.0

### Features

- **ci:** publish electron-updater manifests with every release (#223)
- **desktop:** add the preload bridge, its types and parity's desktop-only list (#224)
- **desktop:** add the updater: settings, the channel rule, the state machine and AppImage updates (#230)
- **desktop:** install a .deb update through pkexec (#232)
- **ui:** add the Updates section to the Settings screen (#225)
- **ui:** add the update button to the top bar (#229)

### Fixes

- **ci:** regenerate the API types when the release sets the version (#222)
- **desktop:** give the .deb's server the full sandbox on Ubuntu 24.04 (#244)
- **desktop:** start the new AppImage unpacked when the old one ran with --appimage-extract-and-run (#245)
- **ui:** warn on Problems and in the workspace when the sandbox is degraded (#241)

## 0.1.1

### Fixes

- **catalog:** read only the index of bundled packs at start-up (#202)
- **cli-mcp:** wait for the lock of a server that no longer answers (#203)
- **content:** require an independent cross-check, pin the hash seed, derive custom expected as the judge does (#201)
- **content:** the review nits left over from #160 (#208)
- **judge:** use the cgroup layer without the cpu controller (#205)
- **judge:** sample peak memory before Linux 5.19 (#209)

## 0.1.0

### Features

- **api:** serve the HTTP API with SSE run events (#89)
- **catalog:** load packs, index them, search and filter (#41)
- **catalog:** load every bundled pack, not only starter (#171)
- **catalog:** add roadmaps, the topic graph with progress per topic (#177)
- **catalog:** add problem sets, the packs' own and yours (#181)
- **catalog:** add wiki pages linked from problems and topics (#179)
- **cli-mcp:** add the CLI, with a command for every feature (#99)
- **cli-mcp:** add the MCP server, with a tool for every feature (#106)
- **cli-mcp:** show the reference ratio and machine speed (#112)
- **content:** define pack format v1 (#33)
- **content:** add the 18-problem starter pack (#39)
- **content:** build packs from openleetcode, NeetCode and LeetCodeDataset, cross-checked (#59)
- **content:** ship the images a statement shows in the pack (#170)
- **content:** add NeetCode 150 batch 6 (greedy and bits) (#74)
- **content:** add NeetCode 150 batch 1 (arrays, windows, stacks) (#76)
- **content:** add Blind 75 batch 4 (dynamic programming) (#66)
- **content:** add NeetCode 150 batch 3 (backtracking, graphs) (#78)
- **content:** add Blind 75 batch 3 (tries, backtracking, graphs, intervals) (#65)
- **content:** add NeetCode 150 batch 2 (binary search, lists, trees, heaps) (#75)
- **content:** add Blind 75 batch 2 (linked list and trees) (#64)
- **content:** add Blind 75 batch 1 (arrays, two pointers, sliding window, binary search) (#61)
- **content:** add Blind 75 batch 5 (greedy, math, bits) (#60)
- **content:** add NeetCode 150 batch 5 (2-D dynamic programming) (#79)
- **content:** add NeetCode 150 batch 4 (advanced graphs, 1-D DP, math) (#77)
- **content:** add the Blind 75 and NeetCode 150 sets, and order the pack by them (#187)
- **content:** add the NeetCode 150 design and random-pointer problems (#192)
- **content:** add the Blind 75 design and node-identity problems (#191)
- **content:** add wiki pages for the NeetCode roadmap topics (#193)
- **core:** add the SQLite store with migrations and backups (#35)
- **core:** keep progress, drafts, stars and custom cases (#46)
- **core:** add machine limits and the run scheduler (#43)
- **core:** run the daily store backup from serve (#100)
- **core:** report the machine's speed and last calibration (#108)
- **desktop:** add the Electron shell that spawns morecode serve (#105)
- **desktop:** package the AppImage, the .deb and the Docker image (#135)
- **desktop:** give the packages and the window the MoreCode icon (#149)
- **desktop:** put a morecode command on PATH from both packages (#151)
- **judge:** fetch and resolve the bundled Python 3.12 and ruff (#32)
- **judge:** add the output checkers (#38)
- **judge:** add the Python harness, case codecs and the fd 3 protocol (#40)
- **judge:** add the sandbox with bubblewrap, cgroup v2 and rlimits (#37)
- **judge:** add the Run and Submit pipeline (#63)
- **judge:** derive a custom checker's expected value from the reference (#82)
- **judge:** calibrate the machine and derive time limits (#86)
- **judge:** calibrate from serve and use the calibrated limits for runs (#101)
- **judge:** carry node identity in pack cases (cycles, random pointers, graphs, tree nodes) (#173)
- **judge:** calibrate the machine only and time references on first use (#174)
- **judge:** design problems and round trips in the pack format (#172)
- **progress:** keep a failing case's message in the history (#95)
- **ui:** add the shell with themes, navigation and the API client (#36)
- **ui:** add the settings screen (#94)
- **ui:** add the Problems screen with search, filters and stars (#96)
- **ui:** add the Roadmap screen, the topic graph with progress per topic (#186)
- **ui:** add problem sets, their progress and your own lists (#185)
- **ui:** add the wiki screen and links to it from the workspace (#184)
- **workspace:** lint and format with the bundled ruff (#102)
- **workspace:** add the problem workspace with editor, timer and draft autosave (#110)
- **workspace:** add Run and Submit, the console, kept cases and the Submissions tab (#127)

### Fixes

- **cli-mcp:** follow the lint and calibration routes that landed (#130)
- **cli-mcp:** send a request with no body as Content-Length: 0 (#142)
- **cli-mcp:** say that a stale calibration is measured again (#148)
- **desktop:** keep the AppImage mounted for the server of a killed app (#159)
- **judge:** define the harness prelude's names for the lint (#118)
- **judge:** let only the harness's own process write results (#119)
- **judge:** remove a run folder the payload locked (#121)
- **judge:** place lint spans right after a BOM and lone CR endings (#146)
- **ui:** attach the Problems arrow keys before the rows are drawn (#128)
- **ui:** wait for the loaded Settings screen in its tests (#144)
