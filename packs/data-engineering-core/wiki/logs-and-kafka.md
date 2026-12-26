+++
title = "Logs and Kafka"
topics = ["Streaming"]
order = 1
+++

![Clicks are appended to a log, and a counter and a loader read it, each from its own offset](visuals/kafka-log.json)

A **log** is a list of events that only grows at its end. Each reader remembers how far it got, so several can read the same events, each in its own time. [Quillby](wiki:streaming#the-clicks-in-these-lessons) puts its clicks into one.

- **Offset**: the number of a click in the log. A reader's own offset is the next one it will read.
- **Producers** write events, and **consumers** read them.
- **Kafka** is a widely used log. It runs on several servers, called **brokers**.

> **More detail.**
>
> - Amazon Kinesis works in much the same way, with other words: a stream has shards, and a record has a sequence number.
> - Since version 4.0 Kafka only runs in **KRaft** mode, where some of its own servers keep track of the others. Older texts name ZooKeeper, a second system that Kafka needed for this.
> - By default a producer waits until every copy that is up to date has the event (`acks=all`). If it has to send again after an error, the event isn't written twice (`enable.idempotence`).
> - A program log, with its lines of errors, is another thing with the same name. Both are written at the end only. A database has one of its own too, which [change data capture](wiki:change-data-capture) reads.

## A queue deletes, a log keeps

![The counter empties a queue, but the log still has the three clicks for a new reader the next day](visuals/kafka-queue.json)

A classic **queue** hands out work, and deletes a message once a reader confirms it. A log lets its readers look, and deletes nothing because it was read. So a new reader still finds the old clicks, and so does an old one after a bug.

- **Queue** (RabbitMQ, Amazon SQS): jobs to do once, such as sending an email.
- **Log** (Kafka, Kinesis): events that several systems want.
- **After a bug**, set the reader's offset back and read again.

> **More detail.**
>
> - A new group of readers in Kafka starts at the end of the log, unless you ask for the beginning with `auto.offset.reset=earliest`.
> - A queue can serve several systems too, with a queue for each. A new one gets only what is sent from then on.
> - A log is awkward for single slow jobs. While a reader is busy with one, everything after it has to wait.
> - The line between the two is thinner than it was. RabbitMQ also has streams, which are logs. Kafka has **share groups**, ready for production since version 4.2, whose readers can confirm each record on its own, as with a queue.

## A topic is cut into partitions

![Ben's clicks have the key ben and all go to partition 1, so they stay in order, while Cleo's go to partition 2](visuals/kafka-keys.json)

One log on one server has a limit. So a **topic**, such as `clicks`, is cut into **partitions**. Each is a log of its own, on one broker or another. Kafka keeps the order within a partition, and not across them.

- **With a key**, a hash of it picks the partition. All of Ben's clicks are in one.
- **Without a key**, clicks are spread out, and Ben's can be read in the wrong order.
- **To choose a key**, ask what has to stay in order: a customer, a cart, an account.
- **One very busy key** fills one partition. That is a [hot spot](wiki:sharding#hot-spots-and-the-celebrity-problem).

> **More detail.**
>
> - The picture uses the hash of Kafka's own producer. With a fourth partition, `cleo` would move from 2 to 3, and `ben` would stay in 1. Her old clicks don't move, so her order is broken. See [why modulo hashing breaks](wiki:consistent-hashing-basics#why-modulo-hashing-breaks).
> - Without a key, the producer fills a batch for one partition and then goes on to another.
> - Each partition usually has copies on several brokers. One copy, the leader, takes the writes. The [ad click counter](wiki:design-ad-click-counter#take-the-click) says how many copies to wait for.

## A group shares the work

![Three counters have a partition each. Counter C crashes, and after 45 seconds counter A takes over its partition](visuals/kafka-group.json)

Readers with the same group name share a topic. In a **consumer group**, each partition has one reader at a time. When a reader fails, another one goes on from the last offset that was saved.

- **Another group** gets every click too. The loader is a group of its own.
- **What came after the saved offset is read twice**, so the counter has to [cope with it](wiki:delivery-guarantees).
- **A rebalance** shares the partitions out again when a reader comes or goes.

> **More detail.**
>
> - Kafka keeps the saved offsets in a topic of its own. By default a consumer saves them every 5 seconds, in the background.
> - 45 seconds is the default. In that time a third of 100 clicks a second makes 1,500. A reader that is shut down properly normally says goodbye, and nobody has to wait.
> - In the picture, A and B keep what they have during a rebalance. That is the newer way, which you turn on with `group.protocol=consumer`. The older one is still the default in version 4.4. As it is set up by default, all readers stop and all partitions are handed out anew.
> - [What if a counter crashes?](wiki:design-ad-click-counter#what-if-a-counter-crashes) shows one way to make the second reading harmless.

## How many partitions?

![Four counters on three partitions leave one idle, and on six partitions all four have work](visuals/kafka-idle.json)

The partitions set how many readers of a group can work at once. A fourth counter on three partitions waits until another one fails. So begin with more partitions than you need today.

- **Start from the speed.** For 4,000 clicks a second and readers that manage 400 each, take at least 10.
- **Pick a number that divides well.** 12 can be shared evenly by 2, 3, 4 or 6 readers.
- **You can add partitions, but not take any away**, and new ones move keys.

> **More detail.**
>
> - Quillby's 100 clicks a second would fit into one partition. It has three here to show how they work.
> - More is not free. Each partition is a folder of files on a broker, and one more thing to share out in a rebalance.
> - In a share group, several readers can work on one partition, so the fourth counter would have work. The price is the order.

## Lag: how far behind a reader is

![A counter is off for 30 minutes and gets a lag of 180,000 clicks, then reads them in 10 minutes](visuals/kafka-lag.json)

**Lag** is the number of clicks a reader still has in front of it. The log holds them, so a reader can be away for a while and lose nothing. How soon it catches up depends on how much faster it reads than new clicks come in.

- **Time to catch up**: 180,000 ÷ (400 read − 100 new a second) = 600 seconds.
- **Lag that keeps growing**: the reader is too slow. Add readers, up to one for each partition, or make each one quicker.
- **Say it in minutes too.** "The dashboard is 30 minutes behind" is clear to everyone.

> **More detail.**
>
> - Kafka counts the lag of each partition: the end of the log minus the offset the group has saved. `kafka-consumer-groups.sh --describe` shows both.
> - If one partition has nearly all the lag, look for a very busy key or a reader that is stuck.
> - A short burst makes lag as well. Raise an alarm when it has grown for some minutes, and not at the first number above 0.
> - The two speeds are assumptions. Measure your own.

## How long to keep the clicks

![Clicks are kept for 7 days, and prices are compacted to the last one of each product](visuals/kafka-keep.json)

A log can't grow for ever. Kafka deletes old events, whether anybody has read them or not. For events you set a number of days. For values that change, such as prices, you can keep the last one of each key. That is **compaction**.

- **By time**: 7 days by default. Choose more than your longest repair can take.
- **By size**: a limit for each partition, if you set one.
- **By key**: a reader that starts at the beginning finds the last price of every product.

> **More detail.**
>
> - Kafka deletes whole files of the log, so a click can stay a little longer than 7 days.
> - If a reader's saved offset is already deleted, it jumps to the end of the log by default, and misses what is between.
> - Putting [many small files into a few large ones](wiki:file-layout-and-tuning#small-files-then-compaction) is called compaction too, but it keeps every row.
> - Compaction runs in the background, and not on the newest part. A reader may still find two prices for the pen, and takes the later one.
> - To delete a key, write it with no value at all (`null`), a **tombstone**. By default Kafka keeps that mark for a day, so that readers see it.
> - The setting is `cleanup.policy`: `delete`, `compact` or both. With `delete`, Kafka can also move old files to cheaper storage, which is called tiered storage.
