+++
title = "State and stream joins"
topics = ["Streaming"]
order = 4
+++

![A stream job takes events and answers from the counts, the waiting events and the copy of a table that it keeps](visuals/state-map.json)

A filter looks at one event and forgets it. To count, or to match one event with another, a job has to remember. What it keeps between events is its **state**.

- **Counts**, sums and open windows.
- **Events that wait** for their partner.
- **A copy of a table**, to look things up.

> **More detail.**
>
> - These are [Quillby](wiki:streaming#the-clicks-in-these-lessons)'s events. The sizes in this lesson are assumptions.
> - Tools that do this include Apache Flink, Spark Structured Streaming and Kafka Streams.
> - State is split by key, as a topic is cut into partitions. Each copy of the job holds the state of the keys that come to it.

## A count is state

![A counter keeps one number for each customer: an entry for each new customer, and a higher number for a customer it has seen](visuals/state-count.json)

"How often has each customer viewed a product today?" The job keeps one number for each customer, and each view reads it and writes it back. The state grows with the number of **keys**, not with the number of events.

- **In memory**: quick, and limited by the machine.
- **On the machine's disk**: slower, and can be larger than memory.

> **More detail.**
>
> - Flink keeps state on the Java heap by default (`HashMapStateBackend`). With RocksDB it lives on the local disk (`EmbeddedRocksDBStateBackend`).
> - Flink's snapshots of state can be incremental with RocksDB, which saves only what changed.
> - A count "today" has to stop at midnight. A window of one day does that. A [time to live](wiki:state-and-stream-joins#state-needs-an-end) doesn't, as it runs from the last write.

## A checkpoint lets it carry on

![A counter saves its counts and offset 43 together, crashes, and a new one loads both and reads two clicks again](visuals/state-checkpoint.json)

State in memory is gone when the job dies. So it saves a **checkpoint** now and then: the state, and the offsets that go with it, on storage that survives. After a crash it loads both and reads the log again from there.

- **Together**: counts without their offset would count clicks twice or miss them.
- **The log** has to still hold what comes after the checkpoint.
- **Output sent** after the checkpoint can be sent again.

> **More detail.**
>
> - Flink doesn't take checkpoints until you turn them on. Spark keeps them in the directory given as `checkpointLocation`.
> - Longer apart means less work while all is well, and more to read again after a crash.
> - A **savepoint** is Flink's snapshot that you ask for, before you change the code or move the job.
> - What makes the output harmless to send twice is in [Delivery guarantees](wiki:delivery-guarantees#a-second-time-without-harm).

## Two streams meet inside a window

![A view waits for a basket event of the same customer and product: Ben's comes in 5 minutes and matches, Cleo's comes after 16](visuals/state-window.json)

A match needs both events, and they come at different times. So the job keeps events of both streams for a while. A **time condition** says which pairs count, here an add within 10 minutes after the view, and so when each can be dropped.

- **Same key**: customer and product.
- **A limit in time**, or the state grows for ever.
- **No match** is known only when the time is up.

> **More detail.**
>
> - This is an **interval join** in Flink SQL. Spark's stream-stream join also needs a time limit and watermarks to clean its state.
> - The job's time comes from the [watermark](wiki:event-time-and-windows#when-is-a-window-finished), so an event that comes too late can find its partner already dropped.
> - The "not added" line needs a left outer join. An inner join writes nothing for Cleo.
> - At 100 clicks a second, 10 minutes of views is up to 60,000 events. A watermark 3 minutes behind holds them for 13, so up to 78,000.
> - Flink and Spark move both streams over the network by the join key. Kafka Streams joins on the record key, so there both topics need that key and the same number of partitions.

## A stream meets a table

![A job holds its own copy of the customers, and when Mia moves to Spain the change reaches it through change data capture](visuals/state-lookup.json)

An order says who bought, and not where they live. Asking the database for each order is slow and loads it. So the job holds a **copy of the table**, and [change data capture](wiki:change-data-capture) brings every change to it.

- **First a full copy**, then the changes.
- **A change is seen after it arrives**, a moment later than in the database.
- **The copy is state**: 2 million customers take memory.

> **More detail.**
>
> - At an assumed 200 bytes a customer, the copy is 400 MB.
> - The [first copy and the log](wiki:change-data-capture#first-a-copy-then-the-log) must meet without a gap.
> - An order and a change of its customer can arrive either way round. A join by event time, below, makes it repeatable.

## Which price did the order get?

![A basket event of 17:59 arrives at 18:01, after the pen's price went up: the price of now gives 34 euros, the price of 17:59 gives 30](visuals/state-price.json)

A value that changes has a history. Join with the value of **now** and the answer depends on when the job ran. Join with the value at the **time of the event** and it is the same every time. That is a **temporal join**.

- **Keep the versions**, each with its time.
- **Drop an old one** once no earlier event can come.
- **By the clock of the job**, only if "now" is what you want.

> **More detail.**
>
> - In Flink SQL: `JOIN prices FOR SYSTEM_TIME AS OF basket.event_time`. It drops a basket event that comes after the watermark has passed its time.
> - A compacted topic, as `prices` is, keeps the last value of each key, and can lose old ones. To run this join again from the start, keep the history.
> - A warehouse has the same question about its dimension tables: these are [slowly changing dimensions](wiki:slowly-changing-dimensions#a-sale-keeps-the-version-of-its-day).

## State needs an end

![With a time to live of 24 hours, Ana's and Mia's counts have expired by Tuesday noon, and Ben's is kept](visuals/state-ttl.json)

A job that never forgets, and keeps getting new keys, grows until it fails. A **time to live** (TTL) lets an entry expire when nothing has written it for that long. It suits a count that starts again, and it can cost a match in a join.

- **Counted from the last write**, not from the first.
- **Gone for the job**: an expired count starts again at 1.
- **Not gone from disk or memory at once**: the space is freed later.

> **More detail.**
>
> - In Flink the TTL counts in processing time. By default an expired value is not returned, and it is removed when the cleanup comes to it.
> - In Flink SQL, `table.exec.state.ttl` sets it. It is 0 by default: no state is cleared just for being idle.
> - A TTL shorter than the job needs gives wrong results with no error.
