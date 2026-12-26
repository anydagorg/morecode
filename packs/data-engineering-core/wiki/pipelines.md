+++
title = "Pipelines"
topics = ["Pipelines"]
overview = "How data leaves the systems that make it, and arrives complete, once and on time"
+++

![One night of a pipeline: orders go from the shop to files, a raw table, a clean table and a dashboard](visuals/pipelines-map.json)

A **pipeline** copies data out of one system and makes it useful in another. Each step is simple by itself. The work is in what goes wrong: a row that is missed, a run that stops halfway, a table that changes its shape.

- **Extract**: how to read a busy database without slowing it down or missing a change.
- **Load and transform**: how to add new data without counting anything twice.
- **Run it every night**: in what order, and what happens after a failure.

> **More detail.**
>
> - In an interview, a pipeline is judged by its bad days. Say what a second run of the same night does, and what happens to a row that comes late.
> - Extract, load, transform is one order of the steps. Some pipelines [transform before they load](wiki:etl-vs-elt).

## The orders in these lessons

![Quillby's orders: 40,000 new a day, 120,000 changed with those included, and 40 million kept](visuals/pipelines-orders.json)

These lessons go on with **Quillby**, the [made-up shop of Foundations](wiki:data-foundations#the-shop-in-these-lessons), and with its `orders` table. The numbers are assumptions.

- **An order** is one row in the shop's own database. Its `status` changes, and so does its `updated_at`.
- **A row** takes 250 bytes, so 40 million of them are 10 GB.
- **A night's run** starts at 02:00 and copies orders to the warehouse.

> **More detail.**
>
> - 40,000 orders are placed, 40,000 ship and 40,000 are delivered on a normal day. These are three different sets of orders, so 120,000 rows change.
> - 120,000 rows × 250 bytes = 30 MB.

## What these lessons cover

- [Full vs incremental extraction](wiki:incremental-extraction): copy the whole table or only what changed, and the rows that the second way misses.
- [Change data capture](wiki:change-data-capture): read every change from the database's own log, deletes too.
- [Loading: append, replace, merge](wiki:loading-data): write rows into the warehouse so that a second load doesn't count them twice.
- [Transforming and deduplicating](wiki:transforming-data): clean the rows, keep one for each order, and build the figures that people read.
- [Idempotency and backfills](wiki:idempotency-and-backfills): make a job safe to run again, then run past days again.
- [Orchestration with DAGs](wiki:orchestration): run the steps in order, try again after a failure, and know which day a run is for.
- [Schema changes and data contracts](wiki:schema-changes-and-contracts): change a table that others read, without breaking them.
