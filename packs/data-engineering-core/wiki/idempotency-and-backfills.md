+++
title = "Idempotency and backfills"
topics = ["Pipelines"]
order = 5
+++

![A job adds Monday's revenue as a new row and runs twice, so the report says €2,000,000; replacing the day instead keeps it at €1,000,000](visuals/backfill-twice.json)

A job is **idempotent** when running it twice leaves the same as running it once. A **backfill** runs a job again for days in the past, so it needs exactly that.

- **Idempotent**: run it again on the same input, and nothing changes.
- **Backfill**: running past days again, after a bug or a new column.
- **Jobs run again**: after a failure, by hand, or for a whole quarter.

> **More detail.**
>
> - A job can fail halfway. If it replaces its day in one transaction, running it again is all the repair that it needs.

## What breaks it

![now() gives another day, append gives two rows, a random id gives two ids and an email is sent twice; each has a replacement](visuals/backfill-breaks.json)

These four make the second run differ from the first. Each has a way out.

- **`now()`**: hand the job the day that it should work on.
- **Append**: replace the day, or merge by key.
- **A random id**: make the id from the row's own values, such as a hash of its key.
- **An email or a payment** can't be taken back: record it and look first, or use a key.

> **More detail.**
>
> - A job can stop after sending and before recording, so only a key that the service checks rules out a second one. [What exactly once covers](wiki:delivery-guarantees#what-exactly-once-covers) says more.
> - A service can take an **idempotency key** with a request and act only once for each key, as in [Methods and idempotency](wiki:api-design#methods-and-idempotency).
> - Appending is safe only with a record of what has been loaded, as in [Loading](wiki:loading-data#a-load-that-runs-twice).

## The date is an input

![A job that is told its day runs for 3 November again in December and fixes it, while a job that asks now() would do 14 December](visuals/backfill-date.json)

The job is told which day to work on, and reads and writes that day only. Then any day can be run again, whenever you like.

- **In**: a day. **Out**: that day's part of the table, replaced.
- **No `now()` inside**, not even in a filter.
- **The data of that day must still be there**: keep the raw rows by date.

> **More detail.**
>
> - A source that only shows how things are now can't be asked how they were on 3 November. That is one reason to keep the raw copies.
> - What the job looks up can have changed since, such as a price. Read it [as it was on that day](wiki:slowly-changing-dimensions#a-sale-keeps-the-version-of-its-day).
> - An orchestrator hands each run [its day](wiki:orchestration#which-day-a-run-is-for).

## A backfill, a few days at a time

![90 days are run again three at a time from 01:00, and tonight's run starts at 02:00 in a place of its own](visuals/backfill-pool.json)

Vouchers have been counted as revenue since 5 August: 90 days to run again. All at once would crowd out tonight's run, and one at a time takes 6 hours. The times are assumptions.

- **Limit** how many days run at once.
- **Keep room** for the normal run, which people are waiting for.
- **Days that build on each other** run one by one, oldest first.

> **More detail.**
>
> - A running total is such a case: each day needs the day before.
> - Try one day first, and look at what it changed.
> - In a warehouse, one statement over all 90 days can be simpler and cheaper than 90 runs, if the query allows it.

## Write to a new table, then swap

![The days since 5 August are computed into a spare table, checked against the live one and then swapped in](visuals/backfill-swap.json)

Fixing the live table day by day shows readers old and new figures side by side. Build a spare table beside it, check it, and swap.

- **Compare** the two: no day missing, and only the days you meant to change.
- **Swap** in one step, as with a [staging table](wiki:loading-data#staging-then-swap).
- **Keep the old table** until people trust the new one.

> **More detail.**
>
> - Days that the nightly run adds while you work have to reach the spare table too, before the swap.
> - What was built from the old figures, such as totals by month, has to be built again after the swap.

## Before you start

![A list of six questions with the answers for the vouchers: which days, safe to rerun, raw data, readers, room and the way back](visuals/backfill-checklist.json)

A backfill changes figures that people may have seen and used already. Answer the questions first.

- **Which days**, and why those? Find the first wrong one.
- **Safe to run twice**, as one of the days may well fail.
- **Tell who reads it** that the figures will change.

> **More detail.**
>
> - In an interview, "I'd backfill it" is a start. Say which days, how many at once, how you check, and how you go back.
