+++
title = "Transforming and deduplicating"
topics = ["Pipelines"]
order = 4
+++

![Two of Monday's orders are loaded, one of them twice, then cleaned to one row each and added up to a revenue of €59](visuals/transform-layers.json)

What a pipeline loads is raw. **Transforming** turns it, step by step, into tables that people can trust: first clean it, then model it.

- **Raw**: the rows as they came, kept as they are.
- **Cleaned**: one row for each thing, with its values written one way.
- **Models**: answers to questions, such as the revenue of each day.

> **More detail.**
>
> - These are the same layers as [raw, cleaned, ready to use](wiki:warehouse-lake-lakehouse#raw-cleaned-ready-to-use). dbt projects often call the last two staging and marts.
> - Because the raw rows are still there, a wrong rule can be fixed and everything after it built again.

## Keep one row for each order

![Rows of two orders are numbered from the newest, and a tie between two rows of 10:00 is broken by their position in the log](visuals/transform-dedup.json)

A load that appends can leave several rows for one order. `ROW_NUMBER` numbers the rows of each order from the newest, and you keep number 1.

```sql
SELECT * FROM (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY order_id
    ORDER BY updated_at DESC, position DESC
  ) AS rn
  FROM raw_orders
) AS numbered
WHERE rn = 1;
```

- **The key** says what counts as a duplicate: here one `order_id`.
- **The order** says which row wins: the latest change.
- **A tie** must be broken, or two runs can keep different rows.

> **More detail.**
>
> - `position` here is the row's place in the database's log, which [change data capture](wiki:change-data-capture#a-change-as-an-event) brings along. Without one, sort by a second column that differs.
> - BigQuery and Snowflake can filter on the number with `QUALIFY`, without the query around it.
> - `DISTINCT` only removes rows that are alike in every column. Two versions of one order are not.

## Cleaning is not modeling

![Cleaning writes a country and a price one way and drops a repeated order, while modeling decides whether delivery and cancelled orders count and whose midnight ends a day](visuals/transform-cleaning.json)

Cleaning makes a value right, whatever the question. Modeling decides what a figure means, and that takes someone who knows the business.

- **Cleaning**: duplicates, types and spellings.
- **Modeling**: what counts as revenue, and which day an order is on.
- **Keep them apart**, so that a new rule doesn't mean cleaning again.

> **More detail.**
>
> - How to fill a missing value is often a rule of the business.
> - A rule written in one model is used by every report that reads it. The same rule copied into five reports will differ one day.
> - How to shape the modeled tables is what [Data modeling](wiki:dimensional-modeling) is about.
> - Don't repair values by hand in the raw table. The next load brings the old ones back, and nobody knows what was changed.

## Rebuild only the days that changed

![Monday's new orders and 200 cancelled orders of Saturday change two days of daily_revenue, and only those two are computed again](visuals/transform-incremental.json)

Building a model again from all 1,000 days, every night, is slow. An **incremental** model redoes only what has changed since its last run.

- **Find the changed days**: those whose revenue may have changed.
- **Rebuild each one whole**, from all its orders, and replace it.
- **Keep a full rebuild** possible, for when a rule changes.

> **More detail.**
>
> - In dbt an incremental model is built whole the first time. Later runs add or update only the rows that a filter inside `is_incremental()` picks, and `--full-refresh` builds it from all again.
> - With a `unique_key`, dbt's `merge` strategy updates rows that are there already instead of adding them twice. Which strategies there are depends on the warehouse.
> - Adding only the new orders to an old sum is fragile: it misses a cancellation, and counts twice what arrives twice.

## One order, two days

![An order placed at 00:30 in Berlin on Monday 2 November counts on Sunday 1 November in a report that uses UTC days](visuals/transform-timezone.json)

A moment is the same everywhere, but the day that it falls on isn't. An order just after midnight in Berlin is still on the day before in UTC.

- **Store the moment** in UTC, or with its time zone.
- **Pick one zone** for what a day is, and write it down.
- **Name the zone**, `Europe/Berlin`: its offset is +1 or +2, by the season.

> **More detail.**
>
> - On 25 October 2026 the clocks in Berlin went back an hour, so that day had 25 hours. In March a day has 23.
> - BigQuery: `DATE(ordered_at, 'Europe/Berlin')`. PostgreSQL, for a `timestamptz`: `(ordered_at AT TIME ZONE 'Europe/Berlin')::date`.
> - In an interview, when you hear "daily", ask: whose day?

## Models build on models

![Two raw tables are cleaned, and daily_revenue and customer_totals are built from the cleaned ones, each built table with a test](visuals/transform-graph.json)

Each model is a table built by a query kept as code, which can read other models. Together they make a graph, and a tool builds them in the right order.

- **In order**: a model is built after the ones that it reads.
- **Tested**: a key is there and unique, and each build [checks it](wiki:data-quality-checks).
- **Reviewed**: a change goes through version control, like other code.

> **More detail.**
>
> - In dbt a data test is a query that looks for wrong rows, and passes when it finds none. `unique`, `not_null`, `accepted_values` and `relationships` come built in.
> - With `dbt build`, when a test on a model fails, the models that read from it are skipped.
> - When and how often the graph runs is the job of an [orchestrator](wiki:orchestration).
