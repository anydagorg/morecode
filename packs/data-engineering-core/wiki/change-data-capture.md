+++
title = "Change data capture"
topics = ["Pipelines"]
order = 2
+++

![A query at night finds one order as it is now, and the database's log has an insert, an update and a delete](visuals/cdc-sees.json)

**Change data capture** (CDC) copies every change of a table, one by one, and not the table. Many tools read them from a list that the database keeps for itself anyway: its log.

## The database already writes a list

![Order 2042 is inserted and updated and order 2041 deleted, and each change goes from the log to the warehouse](visuals/cdc-log.json)

Many databases keep a **log** of every change, to recover their data or to feed replicas. A reader of the log sees what a [query on `updated_at`](wiki:incremental-extraction#what-the-mark-never-sees) can't: deletes, and every step between.

- **Only committed changes** are passed on, in the order they were committed.
- **Seconds behind**, and not a night.
- **Every line has a position**, so the reader can stop and go on where it was.

> **More detail.**
>
> - PostgreSQL calls it the **write-ahead log** (WAL), and a position is an LSN. In MySQL it is the **binary log** (binlog), which feeds its replicas. After a crash MySQL repairs itself from another one, InnoDB's redo log.
> - PostgreSQL up to version 18 needs `wal_level = logical` before a reader can follow it, and a restart to set it.
> - Debezium is a widely used open source reader. It often writes to [Kafka](wiki:logs-and-kafka), where several systems can read the same changes.
> - After a crash a reader can send the last changes again. So whoever gets them must be able to take [the same change twice](wiki:delivery-guarantees#a-second-time-without-harm).
> - PostgreSQL passes on changes to rows, and not a change to the table itself, such as [a new column](wiki:design-orders-pipeline#a-new-column-at-the-source).

## A change, as an event

![The event for change 502 has the operation, the table, the position and the time, and the row before and after](visuals/cdc-event.json)

The reader turns each change into an **event**: what was done, to which row, and what the row was before and after. That is enough to repeat the change somewhere else.

- **Insert**: only an after. **Delete**: only a before.
- **The position** puts the events in order. A time can't, as two changes can have the same one.
- **The key** (`order_id`) says which row to change.

> **More detail.**
>
> - Debezium's names for the operations are `c` (create), `u` (update), `d` (delete) and `r` (read), for the rows of the first copy.
> - By default PostgreSQL logs nothing of the old row for an update that keeps its key, and only the key for a delete. `ALTER TABLE orders REPLICA IDENTITY FULL` logs the whole old row, and makes the log larger.
> - After a delete Debezium also sends an empty message with the same key, a **tombstone**. With [log compaction](wiki:logs-and-kafka#how-long-to-keep-the-clicks) on, it lets Kafka remove every event of that row, the delete too.

## First a copy, then the log

![The reader notes position 400, copies the table as it was then, and goes on from 400, so change 401 isn't lost](visuals/cdc-snapshot.json)

The log is not the whole history, as old parts are deleted. So the reader begins with a full copy, the **snapshot**, and then follows the log. What matters is where the two meet.

- **Note the position first**, then copy the table as it was at that position.
- **Go on from there.** Starting from "now" would lose what changed during the copy.
- **No gap is the aim.** A change that comes twice can be sorted out, a lost one can't.

> **More detail.**
>
> - The copy is read in one transaction that sees the table as it was at its start, however long it takes.
> - A large table can take hours. Debezium can also copy it in pieces while it follows the log, which it calls an incremental snapshot.
> - You need a new snapshot when the log no longer reaches back to your position.

## Don't write to two places

![Order 2044 is saved in the database, the shop's server stops before it tells the queue, and the warehouse never hears of it](visuals/cdc-dual.json)

It looks easier to let the shop send each order to the warehouse itself. But then it writes to two systems, and often no one transaction covers both. This is a **dual write**.

- **One of the two fails**: the systems differ from then on, and no error says so.
- **The other way round is no better**: the queue has an order that the database refused.
- **With the log there is one write.** The rest follows from it.

> **More detail.**
>
> - Two writers can also cross: one marks order 2042 as paid, another cancels it. The database gets the two in one order and the queue in the other. Both writes worked, and the systems still differ.
> - The **outbox** pattern is for an app that wants to send its own messages. It writes the message to a table in the same transaction as the order, and CDC reads that table.

## When the reader stops

![The reader stops on Friday at 18:00, the log kept for it grows by 2 GB an hour, and the disk is full on Sunday at 00:00](visuals/cdc-disk.json)

The log is kept for a reader that may not come back. In PostgreSQL a **replication slot** holds it, by default without any limit. The numbers here are assumptions, but a full disk can stop the shop, and not just the pipeline.

- **Watch how far behind** the reader is, and raise an alarm early.
- **Set a limit**, and accept its price: past it, the reader needs a new snapshot.
- **MySQL doesn't wait**: it deletes its log by age, after 30 days by default, read or not.

> **More detail.**
>
> - 2 GB an hour × 24 = 48 GB after a day, and 60 GB after 30 hours. The log holds the changes of every table, and not just of `orders`.
> - The limits in PostgreSQL are `max_slot_wal_keep_size`, a size, and since version 18 `idle_replication_slot_timeout`, a time without a reader. Both are off unless you set them.
> - Drop the slot of a pipeline you have switched off. It holds the log all the same.
> - A slot can grow with a healthy reader too, when its tables are quiet and others are busy. Debezium has a heartbeat for this.

## Log, triggers or a query

![A query on updated_at finds the last version of a row, while triggers and the log find every change, at the price of a slower write or of a reader to look after](visuals/cdc-ways.json)

Triggers find every change as well: the database runs a bit of code at each write, which adds a line to a table of changes. The customer waits for that second write. The log is written anyway.

- **A query on `updated_at`**: simple, and enough for many reports of yesterday.
- **Triggers**: when you can't get at the log.
- **The log**: deletes, every change, seconds behind. It needs rights on the database and someone to watch it.

> **More detail.**
>
> - A trigger runs in the same transaction as the write. If the trigger fails, the customer's order fails too.
> - In an interview, start from what is needed. "Yesterday's sales at 8:00" doesn't need CDC. "Stock on the site within a minute" may well.
> - CDC only brings the changes. Putting them [into the warehouse's table](wiki:loading-data#updates-and-deletes-keep-the-last) is a step of its own. The whole way is in [Design an orders pipeline with CDC](wiki:design-orders-pipeline).
