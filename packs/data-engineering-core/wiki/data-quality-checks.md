+++
title = "Data quality checks"
topics = ["Quality and operations"]
order = 1
+++

![Six orders of one Thursday: one is repeated, one missing, one has a total below zero, one names a warehouse that doesn't exist and one came two days late](visuals/quality-faults.json)

A load can end without an error and still leave a table like this one. A **data quality check** is a question about the data that a program asks on every run, such as "is any order here twice?".

- **It has a rule**: what must be true of the table.
- **It has a result**: how many rows break the rule.
- **It has a consequence**: stop, warn, or set the rows aside.

> **More detail.**
>
> - Some faults start in the shop, such as a total saved wrong. Others start in the pipeline: a file that is loaded twice, or a [change that the run never sees](wiki:incremental-extraction#what-the-mark-never-sees).

## What to check

![Five checks on Friday morning: complete finds 7103 and 7106, unique 7102, valid 7104, consistent 7105, and fresh finds nothing](visuals/quality-checks.json)

Each of the first four finds a fault that the others pass over. On Friday, order 7106 is simply missing, like 7103. Only on Sunday, when it arrives, does it turn out to be late.

- **Complete** needs something to compare with: the shop's own list.
- **Count different ids**, not rows: a repeated row can hide a missing one.
- **Valid and consistent** need someone who knows what the values mean. The meaning can [change without notice](wiki:schema-changes-and-contracts#kinds-of-change).

> **More detail.**
>
> - In dbt, a test is a query for the rows that break a rule. `unique`, `not_null`, `accepted_values` and `relationships` come built in. The last one finds an order like 7105, whose warehouse isn't in the list.
> - An order like 7106 belongs to its own day: see [Late-arriving data](wiki:late-arriving-data#a-late-sale-takes-the-old-version).
> - An order like 7105 is called an **orphan**. Many warehouses let you declare a foreign key but don't enforce it, so the check is yours to make.
> - Compare sums too, such as the day's revenue here and in the shop. The number of rows can agree while an amount is wrong. In the [design for Quillby's 400 shops](wiki:design-retail-sales#quality-and-operations) the tills count for themselves, which makes such a check easy.
> - A total can be valid and still false. If the shop itself saved €21 for €12, the row looks fine and the sums agree. Comparing it with the order's lines would show it.

## Check before you publish

![Tuesday's 44,000 orders are in staging twice. The check stops the run, the report stays on Monday, and Tuesday is published at 07:40 after a repair](visuals/quality-stops.json)

Load the new day into a [staging table](wiki:loading-data#staging-then-swap), check it there, and publish it only when it passes. Then a day that fails a check delays the report, and stays out of it.

- **Write, check, publish**: three steps, in this order.
- **A failed check holds back** [what needs it](wiki:orchestration#a-run-task-by-task): the publishing step doesn't start.
- **Show the last day** in the report, so that an old one looks old.

> **More detail.**
>
> - You may meet this as **write-audit-publish**.
> - `dbt build` tests a table right after it has built it. When a test fails, the tables that read from it are skipped, but the tested table has already changed. For a table that people read, put the test one step earlier.
> - Snowflake's data metric functions (Enterprise Edition) and Google's data quality scans for BigQuery measure a table on a schedule. They tell you about a fault. To hold back a load, the load itself has to wait for the result.

## Does the load stop?

![Three orders without a country are a warning and the day is published. 9,000 are an error and the load stops](visuals/quality-severity.json)

Stopping has a price: nobody gets the new day. So ask which is worse for the reader, a report without yesterday, or yesterday with this fault in it.

- **Error**: a figure would be wrong, as when every order counts twice. Stop.
- **Warning**: odd, but the figures hold. Publish, and look at it in the morning.
- **One check can do both**, with a limit for each.

> **More detail.**
>
> - dbt has exactly this: `severity` is `error` or `warn`, and `warn_if` and `error_if` take a number of failing rows, such as `">0"` and `">400"`.
> - A warning that comes every day is soon read by nobody. Repair its cause, move its limit, or delete the check.
> - The limits here are assumptions. 400 is about 1% of a day.

## Set bad rows aside

![25 of 40,000 orders have a total in cents. They are kept in a table of their own, repaired and loaded again](visuals/quality-aside.json)

When a few rows are bad and the others are fine, there is a third way: **quarantine**. The good rows go on, and the bad ones wait in a table of their own until someone has repaired them.

- **Keep the row as it came**, with the rule it broke and the date.
- **Say it in the report**: "25 orders left out".
- **Repair and load again** through the same check, and not by hand in the table.
- **Set a limit**: with thousands of bad rows, stop instead.

> **More detail.**
>
> - Left in, the 25 orders would have added €61,875 to a Monday of €1,000,000, at €25 for each order. Left out, they make it €625 too low.
> - When many rows were already published wrong, [restore and load again](wiki:failure-and-recovery#a-bad-deploy-a-week-later).
> - Someone has to own the quarantine table. Count what waits in it, and for how long.
> - Dropping is not the same. In Databricks an expectation can drop a bad row, and then only the count is kept. Its documentation shows how to build a quarantine yourself.
> - With `store_failures`, dbt saves the failing rows in a table. It doesn't take them out of the table that was tested.

## A count outside its range

![32,000 orders fit the range of any day, 28,800 to 48,400, but not the range of Mondays, 36,000 to 44,000. A file was missing](visuals/quality-range.json)

Some faults leave no bad row to find: here everything that arrived is right, and a fifth of the day isn't there. So compare the number of rows with what is **usual** for that weekday.

- **The same weekday**, over the last few weeks.
- **A margin** on both sides: too many orders is a sign as well.
- **Often a warning**: a day can be far from usual and still be right.

> **More detail.**
>
> - The 10% is an assumption. Look at how much past Mondays differed, and choose a margin that they would have passed.
> - Compare with the source where you can. The usual number is for when you can't, or as a second pair of eyes.
> - A shop that grows leaves its old range. Work it out again from recent weeks, and leave out the days that you know were wrong.
> - The same idea works for a sum, an average, or the share of empty values in a column.
