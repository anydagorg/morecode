+++
title = "Design an orders pipeline with CDC"
topics = ["Case studies"]
order = 3
+++

![Order 9004 as it is now, delivered and worth €25, and its history of four states, the first one worth €40](visuals/orders-life.json)

An online shop wants its orders in the warehouse within minutes, with their full history. The shop is [Quillby's](wiki:data-case-studies#the-shops-in-these-designs), on the web. Until now its orders came once a night, as they were at that moment.

## Requirements

![Four questions to answer, and three to leave out](visuals/orders-scope.json)

Ask what "full history" means before you promise it. A nightly copy shows an order once a day at most, so what happens in between is lost. This design keeps every change, from the day it starts.

- **Fresh**: at most 10 minutes behind the shop.
- **Complete**: every change, and deletes too.
- **Kept**: 1,000 days of changes.

> **More detail.**
>
> - If yesterday's figures are enough, take the [nightly run by `updated_at`](wiki:incremental-extraction). It is less to look after.
> - Nothing brings back the steps of an order from before the first day. Say so early.
> - "What each order holds" is in a table of lines. It can take the same way, as a second topic with its own tables.

## Sources and scale

![A first copy of 40 million orders, then 120,000 changes a day, or 417 in each load](visuals/orders-scale.json)

There is one source, the shop's PostgreSQL database, and a reader of its log, as in [change data capture](wiki:change-data-capture). The changes are few. The first copy is the only large thing, and it comes once.

- **120,000 changes** a day are 1.4 a second.
- **The first copy** takes 67 minutes, at 10,000 rows a second.
- **An event** is about 1 KB, so a day is 120 MB.

> **More detail.**
>
> - 40,000 orders are placed, 40,000 shipped and 40,000 delivered on a normal day. Edits, cancellations and deletes are few beside these.
> - After 1,000 days there are 40 million + 120 million changes. As whole events of 1 KB they are 160 GB before compression, and as rows of 250 bytes in `order_versions` 40 GB.
> - The database keeps its log for the reader during the first copy. At [2 GB an hour](wiki:change-data-capture#when-the-reader-stops) that is 2.2 GB, of 60 GB free.

## Data model

![order_changes has a row for each change, and orders_now and order_versions are made from it](visuals/orders-tables.json)

Keep the changes themselves, and make from them what people read. A mistake in a later step is then repaired by running it again, without asking the shop for anything.

- **`order_changes`**: one row is one change of one order, with its **position** in the log.
- **`orders_now`**: one row is one order, as its last change left it.
- **`order_versions`**: one row is one order for as long as nothing about it changed.

> **More detail.**
>
> - `order_versions` has the form of a [type 2 dimension](wiki:slowly-changing-dimensions#type-2-add-a-row-for-each-version): from, to, and no gap between them.
> - Keep the whole event in `order_changes`, for instance as JSON. A field that nobody expected is then kept as well.
> - The position is the event's LSN (`source.lsn` in Debezium). Compare it between changes of **one** order. Transactions overlap, so for different orders it doesn't say which was committed first.
> - The event's own `before` is not needed, because the state before is the row before. So the table can stay on PostgreSQL's default `REPLICA IDENTITY`, and its log doesn't grow.

## Pipeline design

![Order 9004 ships at 15:10, reaches the topic after 2 seconds, and is in both tables at 15:16](visuals/orders-way.json)

The reader works all the time, and the loader every 5 minutes. A change waits 5 minutes at most. A load is assumed to take one, so the 10 minutes hold with room to spare.

- **The key is the order's number**, so all changes of one order are [in one partition](wiki:logs-and-kafka#a-topic-is-cut-into-partitions), in order.
- **A change it already has** is skipped, so [a second time does no harm](wiki:delivery-guarantees#a-second-time-without-harm): same order, same position.
- **The place is saved last**, so a crash [repeats work and loses none](wiki:delivery-guarantees#work-first-at-least-once).

> **More detail.**
>
> - Debezium names the topic after the database's prefix, schema and table, such as `shop.public.orders`, and takes the primary key as the key.
> - Don't turn on [compaction](wiki:logs-and-kafka#how-long-to-keep-the-clicks) for this topic. It may drop every change of an order but the last. Seven days, the default, is time enough to repair a loader.
> - Loading each change by itself would be fresher and cost far more. A warehouse [likes batches](wiki:loading-data#load-in-bulk).
> - A merge has to find its rows. Store `orders_now` by ranges of order numbers, which every event has, a delete's too, and look only at the ranges in the batch.

## Quality and operations

![Monday has one order more here than in the shop, while the reader, the newest change and the log are within their limits](visuals/orders-check.json)

A lost change makes no error. So count the orders of each day on both sides, once a night. During the day, watch how far behind each part is. The limits are assumptions.

- **A gap**: compare the ids of that day, and add what differs to `order_changes`.
- **The log kept for the reader** is the shop's disk. Alert long before it is full.
- **A quiet night** looks like a stopped reader. A regular test change, a **heartbeat**, tells them apart.

> **More detail.**
>
> - Compare the status as well as the count, for orders that nobody touched in the last hour. Newer ones may still be on their way.
> - A loader that stopped is just started again: it goes on from [its saved place](wiki:delivery-guarantees#work-first-at-least-once).
> - 10 GB of log are 5 hours without a reader, and the disk has room for 30.
> - By default PostgreSQL keeps the log for a [replication slot](wiki:change-data-capture#when-the-reader-stops) without a limit, and `max_slot_wal_keep_size` sets one. Debezium's heartbeats are off until you set `heartbeat.interval.ms`, and they change a row in the shop only with `heartbeat.action.query` too.
> - To find where a change is stuck, look at the newest one in the shop, in the topic and in the warehouse. The fault is before the first that is old.

## Deep dives

### The first copy, then every change

![The first copy gives order 9001 as delivered and 9002 as placed, and the log adds that 9002 shipped](visuals/orders-first.json)

The copy and the log [meet at one position](wiki:change-data-capture#first-a-copy-then-the-log). For the history that position is its beginning: a copied order has one row, however long its life was before.

![After a second copy, order 9011 still says placed although the shop deleted it, until a delete is written for rows below 950](visuals/orders-gap.json)

If the reader loses its place in the log, a second copy is needed. It repairs what is there and says nothing of what is gone. Find those orders yourself, and write a delete for each into `order_changes`.

> **More detail.**
>
> - Debezium's `snapshot.mode` is `initial` by default: one copy at the first start. If it stops during that copy, it begins the copy again. With `when_needed` it also makes a new one when its position is no longer in the log.
> - An **incremental snapshot** copies in pieces (1,024 rows by default) while changes go on arriving, and carries on after a stop. When a row changes while its piece is read, Debezium drops the copied one and sends the change.
> - Rows of a copy have the operation `r`. Their time says when they were copied, and not when the order changed.

### Updates, deletes and changes out of order

![Change 924 is read again after 927 was written, and the merge skips it because its position is lower](visuals/orders-late.json)

Old changes come back after a crash, or when an old batch is loaded again. So each row of `orders_now` keeps the position of its last change, and only a higher one may write to it.

```sql
MERGE INTO orders_now AS t
USING last_changes AS s ON t.order_id = s.order_id
WHEN MATCHED AND s.position > t.position AND s.op = 'delete'
  THEN UPDATE SET is_deleted = TRUE, position = s.position
WHEN MATCHED AND s.position > t.position
  THEN UPDATE SET status = s.status, total = s.total,
                  is_deleted = FALSE, position = s.position
WHEN NOT MATCHED THEN
  INSERT (order_id, status, total, is_deleted, position)
  VALUES (s.order_id, s.status, s.total,
          s.op = 'delete', s.position);
```

![With the row of order 9006 removed, its insert brings it back, while a row marked as deleted stays deleted](visuals/orders-deleted.json)

A delete only marks the row, as a row that is gone has no position to compare with. Reports read a view without the marked ones.

> **More detail.**
>
> - `last_changes` has [the last change of each order](wiki:loading-data#updates-and-deletes-keep-the-last) in the batch. With two for an order that has a row, BigQuery stops with an error, and so does Snowflake unless you change `ERROR_ON_NONDETERMINISTIC_MERGE`. With two for a new order, both are inserted.
> - By default a delete event brings only the key. That is why the other columns are left alone.
> - The picture leaves out one case. A change that was being made when the first copy began can carry a lower position than the copied rows, and be skipped. So keep a copy's number before the position, count 0 as the position of a copied row, and compare the two together.
> - After a delete, Debezium sends a second event with the same key and no value, a tombstone. The loader skips it.
> - If a person asks to be forgotten, marking isn't enough: their values have to go from all three tables. [Privacy and access](wiki:privacy-and-access#delete-my-data) has the rest: old versions, backups and the topic.

### The current table and the history

![Change 907 arrives after 915 and takes its place in the history of order 9004](visuals/orders-history.json)

The history has no merge at all. Each change holds from its own time until the next change of the same order, and that is a query over `order_changes`.

```sql
SELECT order_id, op, status, total, changed_at AS valid_from,
       LEAD(changed_at) OVER (
         PARTITION BY order_id ORDER BY position) AS valid_to
FROM order_changes;
```

- **A late change** takes its own place, and nobody repairs a row.
- **Store the result** when the query gets slow, and redo only the orders in the batch.
- **`orders_now` could be a query too**, but the help desk reads it all day.

> **More detail.**
>
> - An order as it was at noon: `valid_from <= noon AND (valid_to > noon OR valid_to IS NULL)`.
> - `changed_at` is the event's `source.ts_ms`: when the database made the change, or when the row was copied.
> - Order by position and not by time, since two changes can have the same time.
> - A delete ends the last version and begins one that says "deleted". Leave that out when you count orders.
> - A later copy has a row for every order, changed or not. Leave out a copied row that says the same as the one before it.
> - For "how long to ship?", one row with [a date for each step](wiki:fact-tables#a-row-that-is-filled-in) is easier to read. It can be made from the history.

### A new column at the source

![The shop adds speed with a default, 40 million old orders send no event, and the warehouse has to fill them in](visuals/orders-column.json)

The log passes on rows, and not the change to the table. New orders bring the new column. Old ones have its default in the shop and nothing here, until you fill it in.

- **Nothing is lost** in between, as `order_changes` keeps whole events.
- **No default in the shop?** Then empty is right for old orders, on both sides.
- **Ask to be told**, in a [contract](wiki:schema-changes-and-contracts#a-data-contract). The shop's team knows of a new column days before its first event.

> **More detail.**
>
> - PostgreSQL doesn't rewrite the old rows for a plain default. It notes the value once and shows it when a row is read, so there is nothing for the log.
> - The connector puts the new field into its events by itself. The tables and the merge don't change: add the column there, and fill it from `order_changes`.
> - A value filled in by hand is lost when a table is made again. Put the default into the query that makes it, or let one incremental snapshot of the table bring the values. If old orders were given different ones, only the snapshot does.
> - Some loads drop a column they don't know, without an error. In [Delta Lake](wiki:warehouse-lake-lakehouse#data-files-and-a-log) a merge ignores it unless schema evolution is on.
> - A renamed or dropped column [is worse](wiki:schema-changes-and-contracts#kinds-of-change), as the old name stops coming.

### The whole design

![The final design: the log, a topic, a table of all changes, and two tables made from it](visuals/orders-design.json)

One table keeps what happened. The current state and the history are two ways to read it.

> **More detail.**
>
> - **What to say in order**: how fresh, the log as the source, every change kept, the position as the judge, deletes marked, and a count at night.
> - **Expect a follow-up on lines**: an order and its lines come in two topics, and [one can arrive before the other](wiki:state-and-stream-joins#two-streams-meet-inside-a-window). Compare them once both are there.
> - **Expect a follow-up on seconds**: let a [stream job](wiki:streaming) keep `orders_now` in a database made for single rows. The history can stay as it is.
> - **Expect a follow-up on the nightly reports**: they read these tables at 02:00, instead of asking the shop.
