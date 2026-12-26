+++
title = "Design an online judge"
topics = ["Case studies"]
order = 8
+++

![Mira's code and 40 test cases meet in a sealed box, and a checker outside compares the answers](visuals/judge-box.json)

Codeforces and LeetCode run your code against hidden test cases and say if it is right. That means running programs from strangers, safely, and thousands at once in a contest.

## Functional requirements

![Four features to offer and four to leave out](visuals/judge-scope.json)

People read a problem, submit code and get a verdict. Agree on those, then add the contest.

- **The verdict**: accepted, wrong answer, too slow, too much memory, or crashed.
- **Five languages** for now. A sixth must be easy to add.
- **Ask what people may see**: only the first wrong case, or all of them.

> **More detail.**
>
> - Our example: Mira solves "Ferry Loads" in Python. Boxes wait in a line, the ferry carries 100 kg, and the program counts the trips. The problem has 40 test cases.

## Non-functional requirements

![1 submission a second on a quiet day, 33 in the contest and 100 in its last ten minutes](visuals/judge-load.json)

The numbers are small, but each submission is expensive: it keeps a processor core busy for about 3 seconds.

- **Safe**: no program can harm the machine or another run, or change its verdict.
- **Quick**: a verdict in about 5 seconds, also at the end of a contest.
- **Never lost**: once we say "received", there will be a verdict.

> **More detail.**
>
> - Our assumptions: 90,000 submissions on a quiet day. In the Harbour Cup 24,000 people submit 10 times each, a quarter of it in the last 10 minutes.
> - The 3 seconds include starting the box and cleaning up. Measure yours.
> - Storage is small: 90,000 programs of 2 KB are 180 MB a day.

## Core entities

Only the submission changes: queued, running, and then its verdict.

- **Problem**: the text, the limits and the test cases.
- **Submission**: who, which problem, the language, the code and the verdict.
- **Contest**: its problems, a start and an end.

> **More detail.**
>
> - Keep big test cases as files in object storage. Workers keep a copy of the ones they used.
> - Give each set of cases a version, and write it on the submission. If a case was wrong, you know which ones to run again.

## API design

![POST answers 202 with a number, and GET with that number says running and later accepted](visuals/judge-api.json)

A run takes seconds, so the first call doesn't wait for it. `202 Accepted` means "received, not done yet".

- **`GET /problems/{name}`** returns the text and the limits, never the hidden cases.
- **`POST /submissions`** stores the code and returns a number.
- **`GET /submissions/{id}`** tells how far it is.

> **More detail.**
>
> ```text
> POST /v1/submissions
>   { "problem": "ferry-loads", "language": "python", "code": "..." }
>   202 { "id": "s81", "status": "queued" }
>
> GET /v1/submissions/s81
>   200 { "status": "wrong answer", "case": 27 }
> ```
>
> - A double click should make one submission. See [idempotency](wiki:api-design#methods-and-idempotency).
> - A [rate limit](wiki:design-rate-limiter) keeps one person from filling the queue.

## High-level design

### Answer first, judge later

![Mira gets the number s81 at once, a worker takes s81 from a queue, and her page asks until the verdict is there](visuals/judge-wait.json)

Put a **queue** between the servers and the workers. Workers **pull** when they are free, so a crowd makes the queue longer and overloads nobody.

- **Save first**, then queue. The queue only holds the number of the row.
- **Asking again** is simple, and any server can answer.
- **The cost**: Mira sees her verdict up to a second late.

> **More detail.**
>
> - 100 submissions a second that take about 4 seconds each make 400 questions a second, which is little. Ask less often when the wait is long.
> - [Server-sent events](wiki:networking#sse-websockets-and-webrtc) save the asking, and cost an open connection for each page.
> - A server can crash between saving and queueing. A job finds rows that have waited too long and queues them again. A deep dive shows why a double is harmless.

### One set of cases, many languages

![One JSON case goes to a Python, a Java and a C++ runner, and the C++ program answers 3 where 2 is right](visuals/judge-languages.json)

Write each case once, as JSON. A small **runner** for each language reads it, calls the function and writes the answer as JSON.

- **A new language** is a new runner, and no case changes.
- **The checker** compares, outside the box.
- **Stop at the first wrong case**, so bad code costs little.

> **More detail.**
>
> - Decimal numbers need a small tolerance. If many answers are right, the problem brings its own checker.
> - Compile once, then run all cases. Compiling needs limits too.
> - One time limit for all is simple, but hard on slow languages. You can set one for each.

### Where the code runs

![A process sees everything, a container shares the kernel, and a small virtual machine has its own](visuals/judge-walls.json)

Give each submission a **small virtual machine**, and throw it away after. The kernel controls the whole machine, so strangers should not share ours.

- **In a container**, one bug in the shared kernel opens the machine and every run on it.
- **The cost**: up to 125 ms a run, and machines that allow virtualization.
- **Never on the API servers**, which can reach the database.

> **More detail.**
>
> - A container is a process with its own view: Linux **namespaces** hide things, and **cgroups** limit use. Docker's default filter blocks about 44 of over 300 system calls, and the rest reach the shared kernel.
> - gVisor is in between: a second kernel, run as a normal program, answers the calls. Programs that make many calls get slower.
> - A locked-down container is a fair first version if you say what it risks.

## Deep dives

### What may a stranger's program do?

![Six bad programs meet six limits: time, memory, processes, network, disk and output](visuals/judge-limits.json)

Compute and answer, nothing else. Many bad programs are honest mistakes, such as a loop that never ends.

- **Two clocks**: processor time, and real time for a program that only sleeps.
- **No network** also keeps the test cases secret.
- **The end of a run** kills all that the program started.

> **More detail.**
>
> - On Linux, cgroups v2 has `memory.max`, `pids.max` and `cpu.max`, and `cgroup.kill` ends the whole group. In Docker: `--network none`, `--read-only`, `--memory`, `--pids-limit`.
> - The program gets one small folder for its own files, which goes with the box.
> - Each run has 10 seconds in all.
> - Give each box a core of its own, or a correct program can be too slow because of its neighbour.

### Can a program fake its verdict?

![A printed "40 of 40" is believed when the verdict comes from the box, and is a wrong answer when a checker outside compares](visuals/judge-forge.json)

Send only the inputs into the box, and compare outside. Whatever a program writes is then only an answer.

- **The right answers** never enter the box, so there is nothing to find.
- **Time and memory** are measured by us, never by the program.

> **More detail.**
>
> - Honest programs print too, to find mistakes. Send the answers through a channel of their own, so prints don't mix with them. This is for order: the comparison outside is what stops a cheat.
> - A program can know the answers of cases that leaked, so hide the cases during a contest.
> - Never show what comes out as HTML.

### What happens in the last ten minutes?

![With 200 boxes 20,000 submissions wait five minutes at 20:00, and with 360 boxes nobody waits](visuals/judge-crowd.json)

Multiply arrivals by seconds for each run: 100 × 3 = 300 busy boxes. Take 360, because at exactly 300 every burst starts a queue.

- **Start them early**: you know when the contest begins.
- **On other days**, add machines when the queue grows.
- **Rank by the time of submitting**, so a slow verdict costs nobody a place.

> **More detail.**
>
> - A machine with 16 cores runs 15 boxes and keeps one core for the worker. So 360 boxes are 24 machines.
> - A new machine can need minutes to start, and the rush lasts only ten.
> - If the queue still grows, run fewer cases during the contest and all of them after it. Tell people first.

### Whose run goes first?

![In one queue Mira waits 100 seconds behind old work, and with two queues her run starts now](visuals/judge-first.json)

The contest's. Give it a queue of its own, and leave a small share for all other work.

- **Old work** comes back when a test case was wrong.
- **The cost**: one machine less for the contest.

> **More detail.**
>
> - 345 boxes finish 115 a second, still over the 100 that arrive. When the contest's queue is empty, its boxes help the other.

### What if a worker dies in the middle of a run?

![Worker A is cut off with s81, worker B gets it after 30 seconds, and A's late result changes nothing](visuals/judge-twice.json)

The queue gives the submission to another worker. So it can run **twice**, and the database must accept only one verdict.

- **Delete last**: the message goes when the verdict is stored.
- **Hide it for longer than a run lasts**: 30 seconds against 10 at most.
- **The cost**: after a crash, the verdict comes half a minute late.

> **More detail.**
>
> ```sql
> UPDATE submissions SET verdict = 'accepted'
> WHERE id = 's81' AND verdict IS NULL;
> -- 0 rows changed: another worker was first.
> ```
>
> - Amazon SQS calls this the **visibility timeout**, 30 seconds by default. It delivers at least once, so a double can come without a crash.
> - Some code may break the worker each time. After three tries, move the message to a **dead-letter queue**, where a person looks at it.
> - To judge old work again on purpose, clear its verdict first.

### The whole design

![The final design: servers save and queue, workers pull, boxes run the code, and a checker writes the verdict](visuals/judge-design.json)

The servers never run a stranger's code, and the boxes never reach our data. Only the workers touch both.

- **The contest board** is a cached table, made again every 10 seconds from the accepted submissions.

> **More detail.**
>
> - **What to say in order**: answer `202` and queue; a box with its own kernel; a limit on everything; compare outside; boxes = arrivals × seconds; one verdict.
> - **If all workers are down**, people can still read and submit. The queue keeps their work.
> - **Expect a follow-up on the board**: one for millions of players is [a design of its own](wiki:design-gaming-leaderboard).
