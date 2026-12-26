+++
title = "Quality and operations"
topics = ["Quality and operations"]
overview = "How to notice that data is wrong or late before the people who read it do"
+++

![Monday's orders are loaded aside, checked and published. A monitor looks at 07:00, and finds the morning when the run never started](visuals/quality-map.json)

A pipeline that ends without an error can still deliver wrong numbers, or old ones. **Quality** is about the data: is it right? **Operations** is about the pipeline, day after day: does it run, on time, and who hears of it when it doesn't?

- **A check** is part of the run. It looks at new data before anyone reads it.
- **A monitor** stands beside the run. It looks at what is published, whether there was a run or not.
- **A person** gets a message that says what is wrong and what to do.

> **More detail.**
>
> - In an interview, most designs end with a pipeline that works. Go on for a minute: how would you notice that it doesn't?
> - What to do after the alarm, such as repairing days in the past, is in [Failure and recovery](wiki:failure-and-recovery), and rests on [Idempotency and backfills](wiki:idempotency-and-backfills).

## The mornings in these lessons

![Orders for each weekday, from 32,000 on a Sunday to 44,000 on a Tuesday, and the times 02:00, 02:40, 07:00 and 08:00](visuals/quality-week.json)

These lessons go on with **Quillby**, the [made-up shop of Foundations](wiki:data-foundations#the-shop-in-these-lessons), and with the hours between its nightly run and the first reader. The numbers are assumptions.

- **A week** has 280,000 orders, and each weekday has its own usual number.
- **The run** starts at 02:00 and is usually ready at 02:40.
- **The report** shows whole days, so in the morning its last day is yesterday.

> **More detail.**
>
> - 40,000 orders at €25 are the €1,000,000 of Monday 2 November 2026, and 32,000 the €800,000 of the Sunday before.
> - The run at 02:00 also brings the orders placed since midnight. The report leaves them out until their day is over.

## What these lessons cover

- [Data quality checks](wiki:data-quality-checks): what to test in a table, and what to do with a day or a row that fails.
- [Monitoring and freshness](wiki:monitoring-and-freshness): how old the data is, what to promise, and an alert that helps.
- [Catalog and lineage](wiki:catalog-and-lineage): find the right table, and see what a figure is made from.
- [Failure and recovery](wiki:failure-and-recovery): retry, restart or restore, and how much you may lose.
- [Privacy and access](wiki:privacy-and-access): what is personal data, who may see it, and how it is deleted.
- [Cost](wiki:data-platform-cost): where the money goes, and what stops paying for nothing.
