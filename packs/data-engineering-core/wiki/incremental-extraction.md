+++
title = "Full vs incremental extraction"
topics = ["Pipelines"]
order = 1
+++

![A full copy moves 10 GB a night, and an incremental one moves the 30 MB that changed](visuals/extract-ways.json)

**Extraction** reads data out of the system that made it. A **full** one copies the whole table each time, an **incremental** one only what is new or changed. [Quillby](wiki:pipelines#the-orders-in-these-lessons) has to choose for its 40 million orders.

## Copy everything

![A full copy grows from 2 GB to 10 GB a night over 1,000 days, while only 30 MB of it changed that day](visuals/extract-full.json)

A full copy is the simplest way, and it repairs itself: a row that was wrong yesterday is right after tonight's copy. Its price grows with the table, not with what changed.

- **Nothing to remember** between two runs, and deleted rows drop out by themselves.
- **Good for small tables**: 5,000 products are copied in a moment.
- **Bad for large ones**: a long read every night, from a database that serves customers.

> **More detail.**
>
> - A full copy forgets the past, as it replaces the old one. If you need to know what a row was last week, keep the copies by date.
> - A copy of the database made for reading (a read replica) takes the load off the main one. It can be a little behind.

## Copy only what changed

![Two nightly runs: the mark is at Monday 23:40, two orders change after it, and the mark moves to Tuesday 19:05](visuals/extract-mark.json)

The pipeline remembers how far it got: the latest `updated_at` it has loaded. That is its **high-water mark**. The next run asks only for rows after it, so the work depends on what changed.

- **The query**: `SELECT * FROM orders WHERE updated_at > :mark`.
- **Move the mark last**, once the rows are loaded. If a run fails, the next one reads them again.
- **The mark is a time from the rows**, not the time the run started.

> **More detail.**
>
> - `updated_at` needs an [index](wiki:database-indexing), or the database still reads the whole table to find a few rows.
> - A table that only gets new rows can use `created_at`, or an id that goes up.
> - The mark lives in a small table of its own, or is the highest `updated_at` in the warehouse.

## What the mark never sees

![Order 3041 is deleted and order 3040 is changed without a new time, and the warehouse keeps the old version of both](visuals/extract-misses.json)

The query finds a row only if the row is still there and its `updated_at` moved. Neither is sure, and the run ends without an error either way. You find out when two numbers don't agree.

- **Deleted rows**: mark them as deleted in the source (a **soft delete**), or read the log.
- **A forgotten `updated_at`**: let the database set it, and not each piece of code.
- **A full copy now and then**, say on Sundays, repairs both.

> **More detail.**
>
> - In MySQL, a column can be declared with `ON UPDATE CURRENT_TIMESTAMP`. PostgreSQL needs a trigger for it.
> - Even then, ask whoever owns the table. A bulk import can switch triggers off.
> - To find deleted rows only, compare the list of ids on both sides. It is far smaller than the table.

## The row that commits late

![Order 3042 gets the time 01:58 but commits at 02:01, after a run at 02:00, and an overlap of 10 minutes finds it](visuals/extract-late.json)

`updated_at` says when a change was made. The run sees it only when it is **committed**, which can be later. In between, the mark may have moved past it. So each run starts a little before its mark.

- **The overlap** has to be longer than your longest transaction.
- **It reads some rows twice**, so the load has to [replace a row by its id](wiki:loading-data), not add it again.
- **It costs little**: 10 minutes more of changes, out of a whole day.

> **More detail.**
>
> - In PostgreSQL, `now()` is the time the transaction started, and it stays the same until the end. A transaction of an hour writes a time that is an hour old.
> - An overlap also helps with two rows that have the same time, one of them read and one committed just after.
> - An id from a sequence has the same problem: 3051 can commit before 3050 does.

## Reading an API

![Payments come in pages of 100, a limit of 60 calls a minute makes the run wait, and a failed page is asked for again](visuals/extract-api.json)

Other companies don't let you into their database. You get an API, which hands out a page at a time, and only so many pages a minute. That limit sets how long the run takes.

- **Follow the pages** to the last one, and keep your place, so a stop costs one page.
- **Obey the limit**: `429` means too many calls, and `Retry-After` can say how long to wait.
- **Ask only for what is new.** All of Quillby's 40 million payments would take over 4 days.

> **More detail.**
>
> - 40 million payments ÷ 100 a page ÷ 60 pages a minute = 6,667 minutes, or 4.6 days.
> - A page is best asked for by the last id you have (a cursor). With page numbers, a payment added or removed moves the others along, and you can repeat or miss one. See [pagination](wiki:api-design#pagination-filtering-and-sorting).
> - Wait longer after each failure, and add a random bit, as in [retries and backoff](wiki:networking#timeouts-retries-and-backoff). [Failure and recovery](wiki:failure-and-recovery#which-failures-to-retry) says which answers are worth a retry.
> - Keep the answers as they came. If your code read them wrongly, you can read them again without a single call.

## Which way to choose

![Products get a full copy, orders are read by what changed, payments by page and carts from the database's log](visuals/extract-choice.json)

Start with a full copy, and leave it when it takes too long or weighs on the source. Then ask two things of the table: does every change move `updated_at`, and are rows ever deleted?

- **Full copy**: the table is small, or has nothing that says what changed.
- **Incremental**: the table is large, and every change moves `updated_at`.
- **The log**: a large table loses rows, or you need every change within seconds. That is [change data capture](wiki:change-data-capture).

> **More detail.**
>
> - In an interview, name what your choice misses before you are asked. "By `updated_at` with an overlap, replacing rows by id, and a full copy on Sundays for the deletes" is a good answer.
> - Many pipelines mix them, a way for each table.
